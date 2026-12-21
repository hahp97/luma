fn main() {
    // Windows napi-sys resolves Node-API symbols from the host at runtime.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        napi_build::setup();
    }
}
