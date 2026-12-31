// The six osp_gfx_* imports with no window or GPU [EXAMPLES-GRAPHICS-HEADLESS]: scripts/test.sh links the unchanged
// scenes against it, so their Osprey code runs on any machine. The clock steps FRAME_MS per frame, and each
// SAMPLE_EVERY-th frame prints every slot a shader would read, so the output is the same on every run. Closing
// prints how many values the scene pushed and a digest of all of them in order (the FNV-1a constants, folded a 64-bit word at a time), which pins the frames
// between two samples as well.
// The run outlasts the longest period in base.osp (558 s), so a turn that should wrap is seen to.
#include "../ospgfx_abi.h"
#include <stdio.h>

#define FRAMES 660
#define FRAME_MS 997
#define SAMPLE_EVERY 60

#define FNV_OFFSET 14695981039346656037ULL
#define FNV_PRIME 1099511628211ULL

static OspGfxUniforms uniforms;
static int64_t frame;
static uint64_t pushed;
static uint64_t digest = FNV_OFFSET;

static void fold(int64_t n) { digest = (digest ^ (uint64_t)n) * FNV_PRIME; }

static int64_t record(void *win, int64_t slot, int64_t value, float unit) {
  fold(slot);
  fold(value);
  pushed++;
  return osp_gfx_slot_store(win, slot, value, unit);
}

void *osp_gfx_open(int64_t width, int64_t height, int64_t scale, const char *title, const char *shader,
                   const char *fragment) {
  if (!osp_gfx_extent_ok(width, height)) return NULL;
  printf("open %s: %lldx%lld x%lld %s %s\n", title, (long long)width, (long long)height,
         (long long)osp_gfx_clamp_scale(scale), shader, osp_gfx_fragment_entry(fragment));
  return &uniforms;
}

int64_t osp_gfx_set(void *win, int64_t slot, int64_t value) {
  return record(win, slot, value, OSP_GFX_FIXED_ONE);
}

int64_t osp_gfx_set_milli(void *win, int64_t slot, int64_t thousandths) {
  return record(win, slot, thousandths, OSP_GFX_MILLI_ONE);
}

int64_t osp_gfx_draw(void *win) {
  const OspGfxUniforms *u = win;
  if (!u) return 0;
  if (frame % SAMPLE_EVERY == 0) {
    printf("frame %lld:", (long long)frame);
    for (int i = 0; i < OSP_GFX_SLOTS; i++) printf(" %.4f", (double)u->slot[i]);
    putchar('\n');
  }
  return ++frame < FRAMES;
}

int64_t osp_gfx_ticks(void *win) { return win ? frame * FRAME_MS : 0; }

int64_t osp_gfx_close(void *win) {
  printf("%llu values pushed, digest %016llx\n", (unsigned long long)pushed, (unsigned long long)digest);
  puts(win ? "close" : "close without a window");
  fflush(stdout);
  return win != NULL;
}
