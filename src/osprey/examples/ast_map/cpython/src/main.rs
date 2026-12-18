// [AST-COMPARE] Read CPython's live AST schema and verify it against its standard library.
use pyo3::{
    exceptions::{PyRuntimeError, PySyntaxError, PyValueError},
    prelude::*,
    types::{PyBytes, PyDict, PyTuple},
};
use std::{collections::BTreeSet, env, error::Error, fs};

type Object<'py> = Bound<'py, PyAny>;
type FieldKey = (String, String);

const DEPRECATED: &[&str] = &[
    "Num",
    "Str",
    "Bytes",
    "NameConstant",
    "Ellipsis",
    "Index",
    "ExtSlice",
    "Suite",
    "AugLoad",
    "AugStore",
    "Param",
];
const KEYWORDS: &[&str] = &[
    "type",
    "union",
    "untagged",
    "alias",
    "function",
    "async",
    "typeDiagram",
];

fn name(object: &Object<'_>) -> PyResult<String> {
    object.getattr("__name__")?.extract()
}

fn identifier(name: &str) -> String {
    if KEYWORDS.contains(&name) {
        format!("{name}_")
    } else {
        name.to_owned()
    }
}

fn classes<'py>(base: &Object<'py>) -> PyResult<Vec<Object<'py>>> {
    let mut all = vec![base.clone()];
    let mut index = 0;
    while let Some(parent) = all.get(index) {
        for child in parent.call_method0("__subclasses__")?.try_iter()? {
            let child = child?;
            if child.getattr("__module__")?.extract::<String>()? == "ast"
                && !DEPRECATED.contains(&name(&child)?.as_str())
                && !all.iter().any(|known| known.is(&child))
            {
                all.push(child);
            }
        }
        index += 1;
    }
    all.remove(0);
    Ok(all)
}

fn optional_inner<'py>(kind: &Object<'py>) -> PyResult<Option<Object<'py>>> {
    match kind.getattr("__args__") {
        Ok(args) => Ok(args
            .cast::<PyTuple>()?
            .iter()
            .find(|arg| !arg.is(kind.py().None().bind(kind.py()).get_type()))),
        Err(error) if error.is_instance_of::<pyo3::exceptions::PyAttributeError>(kind.py()) => {
            Ok(None)
        }
        Err(error) => Err(error),
    }
}

fn is_list(kind: &Object<'_>) -> PyResult<bool> {
    if !kind.hasattr("__origin__")? {
        return Ok(false);
    }
    Ok(kind
        .getattr("__origin__")?
        .is(kind.py().get_type::<pyo3::types::PyList>()))
}

fn type_diagram(kind: &Object<'_>, widened: bool) -> PyResult<String> {
    if let Some(inner) = optional_inner(kind)? {
        let item = type_diagram(&inner, false)?;
        return Ok(match (is_list(kind)?, widened) {
            (true, true) => format!("List<Option<{item}>>"),
            (true, false) => format!("List<{item}>"),
            (false, _) => format!("Option<{item}>"),
        });
    }
    let name = name(kind)?;
    Ok(match name.as_str() {
        "str" => "String".to_owned(),
        "int" => "Int".to_owned(),
        "object" => "Constant".to_owned(),
        "bool" => "Bool".to_owned(),
        "float" => "Float".to_owned(),
        _ => identifier(&name),
    })
}

fn fields<'py>(class: &Object<'py>) -> PyResult<Bound<'py, PyDict>> {
    class
        .getattr("_field_types")?
        .cast_into::<PyDict>()
        .map_err(Into::into)
}

fn value_matches(value: &Object<'_>, kind: &Object<'_>, nullable: &mut bool) -> PyResult<bool> {
    if let Some(inner) = optional_inner(kind)? {
        if !is_list(kind)? {
            return if value.is_none() {
                Ok(true)
            } else {
                value_matches(value, &inner, nullable)
            };
        }
        for entry in value.cast::<pyo3::types::PyList>()?.iter() {
            if entry.is_none() {
                *nullable = true;
            } else if !value_matches(&entry, &inner, nullable)? {
                return Ok(false);
            }
        }
        return Ok(true);
    }
    value.is_instance(kind)
}

fn validate(node: &Object<'_>, widened: &mut BTreeSet<FieldKey>) -> PyResult<()> {
    let class = node.get_type().into_any();
    let class_name = name(&class)?;
    for (key, kind) in fields(&class)?.iter() {
        let field = key.extract::<String>()?;
        let mut nullable = false;
        if !value_matches(&node.getattr(field.as_str())?, &kind, &mut nullable)? {
            return Err(PyRuntimeError::new_err(format!(
                "{class_name}.{field} has the wrong type"
            )));
        }
        if nullable {
            widened.insert((class_name.clone(), field));
        }
    }
    Ok(())
}

fn verify_file(
    ast: &Bound<'_, PyModule>,
    path: &Object<'_>,
    known: &BTreeSet<String>,
    widened: &mut BTreeSet<FieldKey>,
) -> PyResult<Option<usize>> {
    let filename = path.str()?;
    let source = path.call_method0("read_bytes")?;
    let tree = match ast.call_method1("parse", (source.cast::<PyBytes>()?, &filename)) {
        Ok(tree) => tree,
        Err(error)
            if error.is_instance_of::<PySyntaxError>(ast.py())
                || error.is_instance_of::<PyValueError>(ast.py()) =>
        {
            return Ok(None);
        }
        Err(error) => return Err(error),
    };
    let mut count = 0;
    for node in ast.call_method1("walk", (tree,))?.try_iter()? {
        let node = node?;
        if !known.contains(&name(&node.get_type().into_any())?) {
            return Err(PyRuntimeError::new_err(format!(
                "{filename}: undeclared AST node"
            )));
        }
        validate(&node, widened)
            .map_err(|error| PyRuntimeError::new_err(format!("{filename}: {error}")))?;
        count += 1;
    }
    Ok(Some(count))
}

fn field_lines(
    class: &Object<'_>,
    indent: &str,
    widened: &BTreeSet<FieldKey>,
) -> PyResult<Vec<String>> {
    if class.getattr("_fields")?.len()? == 0 {
        return Ok(Vec::new());
    }
    let class_name = name(class)?;
    fields(class)?
        .iter()
        .map(|(key, kind)| {
            let field = key.extract::<String>()?;
            let nullable = widened.contains(&(class_name.clone(), field.clone()));
            Ok(format!(
                "{indent}{}: {}",
                identifier(&field),
                type_diagram(&kind, nullable)?
            ))
        })
        .collect()
}

fn variant(class: &Object<'_>, widened: &BTreeSet<FieldKey>) -> PyResult<String> {
    let name = name(class)?;
    let lines = field_lines(class, "    ", widened)?;
    Ok(if lines.is_empty() {
        format!("  {name}")
    } else {
        format!("  {name} {{\n{}\n  }}", lines.join("\n"))
    })
}

fn declaration(
    class: &Object<'_>,
    all: &[Object<'_>],
    base: &Object<'_>,
    widened: &BTreeSet<FieldKey>,
) -> PyResult<Option<String>> {
    let mut variants = Vec::new();
    for candidate in all {
        if candidate.getattr("__base__")?.is(class) {
            variants.push(variant(candidate, widened)?);
        }
    }
    let name = identifier(&name(class)?);
    if !variants.is_empty() {
        Ok(Some(format!(
            "union {name} {{\n{}\n}}",
            variants.join("\n")
        )))
    } else if class.getattr("__base__")?.is(base) {
        Ok(Some(format!(
            "type {name} {{\n{}}}",
            field_lines(class, "  ", widened)?
                .into_iter()
                .map(|line| format!("{line}\n"))
                .collect::<String>()
        )))
    } else {
        Ok(None)
    }
}

fn inspect(py: Python<'_>) -> Result<String, Box<dyn Error>> {
    let ast = py.import("ast")?;
    let base = ast.getattr("AST")?;
    let all = classes(&base)?;
    let known = all.iter().map(name).collect::<PyResult<BTreeSet<_>>>()?;
    let stdlib = py
        .import("pathlib")?
        .getattr("Path")?
        .call1((ast.getattr("__file__")?,))?
        .getattr("parent")?;
    let mut widened = BTreeSet::new();
    let (mut files, mut nodes) = (0, 0);
    for path in stdlib.call_method1("rglob", ("*.py",))?.try_iter()? {
        if let Some(count) = verify_file(&ast, &path?, &known, &mut widened)? {
            files += 1;
            nodes += count;
        }
    }
    let corrected = widened
        .iter()
        .map(|(class, field)| format!("{class}.{field}"))
        .collect::<Vec<_>>()
        .join(", ");
    println!(
        "python: {} classes; verified {nodes} nodes from {files} stdlib files; lists holding None: {corrected}",
        all.len()
    );
    let version = Python::version_str()
        .split_whitespace()
        .next()
        .ok_or("missing CPython version")?;
    let header = format!(
        "# CPython {version} `ast` module, read from the running interpreter.\n# Source: https://github.com/python/cpython/blob/main/Parser/Python.asdl (PSF License Version 2,\n# Copyright (c) 2001 Python Software Foundation). Generated; do not edit.\ntypeDiagram\n\n# Any Python constant: None, bool, int, float, complex, str, bytes or Ellipsis.\nalias Constant = String"
    );
    let mut blocks = vec![header];
    for class in &all {
        if let Some(block) = declaration(class, &all, &base, &widened)? {
            blocks.push(block);
        }
    }
    Ok(blocks.join("\n\n") + "\n")
}

fn main() -> Result<(), Box<dyn Error>> {
    let output = env::args_os()
        .nth(1)
        .ok_or("usage: python_ast <output.td>")?;
    fs::write(output, Python::attach(inspect)?)?;
    Ok(())
}
