// Built inside the pinned upstream oxc_linter crate. Reads one script on stdin.
use oxc_allocator::Allocator;
use oxc_linter::{
    ConfigStore, ConfigStoreBuilder, ContextSubHost, ContextSubHostOptions, ExternalPluginStore,
    FixKind, Fixer, LintOptions, Linter, ModuleRecord, Oxlintrc,
};
use oxc_parser::Parser;
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;
use serde_json::json;
use std::{
    io::{self, Read},
    path::Path,
    sync::Arc,
};

fn main() {
    let args: Vec<_> = std::env::args().collect();
    let path = Path::new(&args[1]);
    let fix = args[2] == "fix";
    let mut source = String::new();
    io::stdin().read_to_string(&mut source).unwrap();
    let allocator = Allocator::default();
    let source_type = SourceType::from_path(path).unwrap();
    let parsed = Parser::new(&allocator, &source, source_type).parse();
    // The editor's language service reports syntax errors. Never fix invalid input.
    if !parsed.diagnostics.is_empty() {
        println!("{}", json!({"issues": [], "text": source, "invalid": true}));
        return;
    }
    let semantic = SemanticBuilder::new_linter()
        .build(&parsed.program)
        .semantic;
    let record = Arc::new(ModuleRecord::new(path, &parsed.module_record, &semantic));
    let mut plugins = ExternalPluginStore::default();
    // Setup bindings can be used by a template outside the supplied script block.
    let config = if args[3] == "vue" {
        ConfigStoreBuilder::from_oxlintrc(
            false,
            Oxlintrc::from_string(r#"{"rules":{"no-unused-vars":"off"}}"#).unwrap(),
            None,
            &mut plugins,
            None,
        )
        .unwrap()
    } else {
        ConfigStoreBuilder::default()
    };
    let config = config.build(&mut plugins).unwrap();
    let options = LintOptions {
        fix: if fix { FixKind::SafeFix } else { FixKind::None },
        ..Default::default()
    };
    let messages = Linter::new(
        options,
        ConfigStore::new(config, Default::default(), plugins),
        None,
    )
    .run(
        path,
        vec![ContextSubHost::new(
            semantic,
            record,
            0,
            ContextSubHostOptions::default(),
        )],
        &allocator,
    );
    let offset = |byte: u32| source[..byte as usize].encode_utf16().count();
    let issues: Vec<_> = messages
        .iter()
        .map(|m| {
            json!({
                "start": offset(m.span.start), "end": offset(m.span.end),
                "code": m.error.code.to_string(), "message": m.error.message,
            })
        })
        .collect();
    let result = Fixer::new(&source, messages, Some(source_type)).fix();
    println!("{}", json!({"issues": issues, "text": result.fixed_code}));
}
