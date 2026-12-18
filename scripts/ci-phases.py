# osprey: flavor=python
"""[CI-PHASES] The CI workflow keeps three phases, or lint fails.

1. Build & analyze: jobs that need nothing (including build and lint), timeout <= 15m. No tests.
2. Tests: every other job except `coverage` and `ci`. Each needs only phase 1 jobs,
   including build and lint, has timeout <= 15m, and never writes actions/cache (restore only).
3. Coverage: `coverage` needs every job that uploads a coverage-* artifact, needs only
   test jobs, has timeout <= 5m, and enforces `--baseline` ([COVERAGE-RATCHET]).
Then `ci` needs every job. Prints each broken rule, then "<n> jobs, <m> failed".
Run: CI_WORKFLOW=.github/workflows/ci.yml osprey scripts/ci-phases.py --run
"""

PHASE_ONE_BUDGET = 15
TEST_BUDGET = 15
COVERAGE_BUDGET = 5


class Job:
    name: str
    needs: list[str]
    timeout: int
    coverage: bool
    writes_cache: bool
    uses_baseline: bool


class Parse:
    jobs: list[Job]
    current: Job
    started: bool
    in_jobs: bool


EMPTY = Job(name="", needs=[], timeout=0, coverage=False, writes_cache=False, uses_baseline=False)


def text(path):
    return unwrap_or(readFile(path), "")


def needs_of(value):
    bare = unwrap_or(replace(unwrap_or(replace(value, "[", ""), value), "]", ""), value)
    return filterList(mapList(unwrap_or(split(bare, ","), []), trim), lambda n: n != "")


def job_header(line):
    return startsWith(line, "  ") and not startsWith(line, "   ") and endsWith(trim(line), ":") and not startsWith(trim(line), "#")


def job_field(line):
    return startsWith(line, "    ") and not startsWith(line, "     ")


def with_field(job, line):
    t = trim(line)
    if startsWith(t, "#"):
        return job
    elif job_field(line) and startsWith(t, "needs:"):
        return Job(name=job.name, needs=needs_of(drop(t, len("needs:"))), timeout=job.timeout, coverage=job.coverage, writes_cache=job.writes_cache, uses_baseline=job.uses_baseline)
    elif job_field(line) and startsWith(t, "timeout-minutes:"):
        minutes = unwrap_or(parseInt(trim(drop(t, len("timeout-minutes:")))), 0)
        return Job(name=job.name, needs=job.needs, timeout=minutes, coverage=job.coverage, writes_cache=job.writes_cache, uses_baseline=job.uses_baseline)
    elif startsWith(t, "name: coverage-"):
        return Job(name=job.name, needs=job.needs, timeout=job.timeout, coverage=True, writes_cache=job.writes_cache, uses_baseline=job.uses_baseline)
    elif contains(t, "uses: actions/cache@"):
        return Job(name=job.name, needs=job.needs, timeout=job.timeout, coverage=job.coverage, writes_cache=True, uses_baseline=job.uses_baseline)
    elif contains(t, "--baseline"):
        return Job(name=job.name, needs=job.needs, timeout=job.timeout, coverage=job.coverage, writes_cache=job.writes_cache, uses_baseline=True)
    else:
        return job


def closed(state):
    return listConcat(state.jobs, [state.current]) if state.started else state.jobs


def step(state, line):
    if not state.in_jobs:
        return Parse(jobs=state.jobs, current=state.current, started=state.started, in_jobs=line == "jobs:")
    elif job_header(line):
        name = take(trim(line), len(trim(line)) - 1)
        return Parse(jobs=closed(state), current=Job(name=name, needs=[], timeout=0, coverage=False, writes_cache=False, uses_baseline=False), started=True, in_jobs=True)
    else:
        return Parse(jobs=state.jobs, current=with_field(state.current, line), started=state.started, in_jobs=True)


def parsed(workflow):
    return closed(foldList(lines(text(workflow)), Parse(jobs=[], current=EMPTY, started=False, in_jobs=False), step))


def names(jobs):
    return mapList(jobs, lambda j: j.name)


def missing(wanted, have):
    return filterList(wanted, lambda n: not listContains(have, n))


def when(flag, message):
    return [message] if flag else []


def phase_one_findings(job):
    return when(job.timeout < 1 or job.timeout > PHASE_ONE_BUDGET, f"{job.name}: timeout-minutes {job.timeout} is over the {PHASE_ONE_BUDGET}-minute phase 1 budget")


def test_findings(job, phase_one):
    stray = missing(job.needs, phase_one)
    roots = missing(["build", "lint"], job.needs)
    return listConcat(
        listConcat(
            when(len(stray) > 0, f"{job.name}: a test job needs only phase 1 jobs, not {join(stray, ', ')}"),
            when(len(roots) > 0, f"{job.name}: a test job needs build and lint, missing {join(roots, ', ')}"),
        ),
        listConcat(
            when(job.timeout < 1 or job.timeout > TEST_BUDGET, f"{job.name}: timeout-minutes {job.timeout} is over the {TEST_BUDGET}-minute test budget; split the job"),
            when(job.writes_cache, f"{job.name}: phase 2 test jobs must use actions/cache/restore, not actions/cache"),
        ),
    )


def coverage_findings(coverage, jobs, tests):
    writers = names(filterList(jobs, lambda j: j.coverage))
    unread = missing(writers, coverage.needs)
    early = missing(coverage.needs, tests)
    return listConcat(
        listConcat(
            when(len(unread) > 0, f"coverage: does not need the coverage writers {join(unread, ', ')}"),
            when(len(early) > 0, f"coverage: needs only test jobs, not {join(early, ', ')}"),
        ),
        listConcat(
            listConcat(
                when(coverage.timeout < 1 or coverage.timeout > COVERAGE_BUDGET, f"coverage: timeout-minutes {coverage.timeout} is over {COVERAGE_BUDGET}"),
                when(len(writers) == 0, "coverage: no test job uploads a coverage-* artifact"),
            ),
            when(not coverage.uses_baseline, "coverage: must pass --baseline to enforce [COVERAGE-RATCHET]"),
        ),
    )


def find(jobs, name):
    return foldList(jobs, EMPTY, lambda found, j: j if j.name == name else found)


def findings(jobs):
    phase_one_jobs = filterList(jobs, lambda j: len(j.needs) == 0)
    phase_one = names(phase_one_jobs)
    tests = filterList(jobs, lambda j: len(j.needs) > 0 and j.name != "coverage" and j.name != "ci")
    ci = find(jobs, "ci")
    coverage = find(jobs, "coverage")
    unrequired = missing(filterList(names(jobs), lambda n: n != "ci"), ci.needs)
    shape = when(not (listContains(phase_one, "build") and listContains(phase_one, "lint")), "phase 1 must have the jobs build and lint")
    has_tests = when(len(tests) == 0, "phase 2 must have at least one test job")
    gate = when(coverage.name != "coverage", "phase 3: there is no coverage job")
    final = when(ci.name == "ci" and len(unrequired) > 0, f"ci: does not require {join(unrequired, ', ')}") if ci.name == "ci" else ["there is no ci job"]
    p1 = foldList(phase_one_jobs, [], lambda acc, j: listConcat(acc, phase_one_findings(j)))
    each = foldList(tests, [], lambda acc, j: listConcat(acc, test_findings(j, phase_one)))
    covered = coverage_findings(coverage, jobs, names(tests)) if coverage.name == "coverage" else []
    return listConcat(listConcat(listConcat(listConcat(listConcat(listConcat(shape, has_tests), gate), final), p1), each), covered)


def main_report():
    workflow = unwrap_or(env("CI_WORKFLOW"), ".github/workflows/ci.yml")
    jobs = parsed(workflow)
    found = findings(jobs) if len(jobs) > 0 else [f"{workflow}: no jobs read"]
    return join(mapList(found, lambda f: f + "\n"), "") + f"{len(jobs)} jobs, {len(found)} failed"


def checked():
    match attempt(main_report):
        case Success(value=report):
            return report
        case Error(message=_):
            return "an arithmetic fault stopped the check, 1 failed"


print(checked())
