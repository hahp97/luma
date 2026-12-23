use napi_derive::napi;

#[napi]
pub fn render_timed(
    points: Vec<f64>, layers: Vec<f64>, seconds: f64, event: u32,
    progress: f64, controls: Vec<f64>,
) -> napi::Result<Vec<u32>> {
    luma_core::render_timed(&points, &layers, seconds, event, progress, &controls)
        .map_err(napi::Error::from_reason)
}

#[napi]
pub fn render_frame(colors: Vec<u32>, brightness: u32, offset: u32) -> napi::Result<Vec<u32>> {
    luma_core::render(&colors, brightness, offset as usize).map_err(napi::Error::from_reason)
}

#[napi]
pub fn render_scene(
    points: Vec<f64>,
    layers: Vec<f64>,
    seconds: f64,
    event: u32,
    progress: f64,
) -> napi::Result<Vec<u32>> {
    luma_core::render_scene(&points, &layers, seconds, event, progress)
        .map_err(napi::Error::from_reason)
}
