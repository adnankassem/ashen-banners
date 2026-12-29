# Jade Ford in first person

A walkable study of the six champions at Jade Ford. The camera stays on the bridge. Combat, the other lanes and the match simulation belong to the native game.

From the repository root, after the normal Blood setup, install Rust via rustup and run

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
brew install trunk
sh web/run.sh
```

Open [localhost:8127](http://localhost:8127/) in a desktop browser with hardware acceleration, WebGL 2 and EXT_color_buffer_float. The initial WebAssembly download includes the scene and is about 57 MiB. Trunk generates the browser bootstrap. Run the script again after changing Blood or the assets. For a static build, run `trunk build --release` inside web after exporting the scene and serve web/dist over HTTP.

Click for mouse look and press Escape to release it. Arrow keys also turn the camera. Walk with WASD, hold left Shift to move faster and C to crouch. H toggles the guide. G isolates the effect of indirect sunlight. Keys 1 through 6 face Wei, Luo, Bao, Shen, Han and Gu. Key 7 looks down the bridge. For a clean opening frame append #wei, #luo, #bao, #shen, #han, #gu or #bridge to the URL before loading.

## Light and scale

The [Xuzhou lamellar armour photograph](https://commons.wikimedia.org/wiki/File:铁札甲_徐州.jpg) shows small bright edges against dark gaps and a matte binding. The [Huangshan photograph](https://commons.wikimedia.org/wiki/File:Huangshan_pic_4.jpg) shows warm stone separating from progressively cooler ridges. These guided lighting and materials. All geometry and texture data come from this repository. The original metre scale, 6.3 m carriageway and stylised proportions are preserved.

* At build time tools/ford.blood solves the champion rigs, settles the cloth, skins the finest meshes and places them on the arch. It writes an intermediate file under build. The asset files stay untouched.
* At load time the GPU renders sunlight into a depth, normal and reflected radiance map. Each of 196,608 probes integrates 192 samples over a disk in sun space. The result approximates one diffuse bounce. It only sees surfaces visible from the sun and can leak through thin objects. Small breathing movements use the resting shadow.
* Each frame interpolates the probe field and shades the visible surfaces with normal maps, filtered shadows and a GGX specular lobe. Metal rays sample the sun map and fall back to a sky gradient. The river reflects procedural sky. Focus uses central depth and exposure follows the viewing direction. The RGBA16F scene is tone mapped for standard browser output. This does not request HDR monitor mode.

Run `cargo test` in web for movement tests and `cargo clippy --target wasm32-unknown-unknown -- -D warnings` for the browser code. Check the actual shaders by loading the release build in a browser.
