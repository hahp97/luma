use napi_derive::napi;

#[napi]
pub fn render_frame(colors: Vec<u32>, brightness: u32, offset: u32) -> napi::Result<Vec<u32>> {
    luma_core::render(&colors, brightness, offset as usize).map_err(napi::Error::from_reason)
}
