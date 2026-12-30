#[cfg(target_arch = "wasm32")]
mod browser;
mod camera;
#[cfg(target_arch = "wasm32")]
mod gpu;

fn main() {
    #[cfg(target_arch = "wasm32")]
    browser::start();
}
mod motion;
