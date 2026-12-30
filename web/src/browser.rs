use crate::camera::Camera;
use crate::gpu;
use glam::{Mat4, Vec3};
use glow::{Context, HasContext};
use gpu::*;
use std::{cell::RefCell, rc::Rc};
use wasm_bindgen::{JsCast, closure::Closure};
use web_sys::{HtmlCanvasElement, KeyboardEvent, MouseEvent};

const QUAD: &str = include_str!("quad.vert");
const MESH: &str = include_str!("mesh.vert");
pub fn start() {
    console_error_panic_hook::set_once();
    let win = web_sys::window().unwrap();
    let doc = win.document().unwrap();
    let canvas: HtmlCanvasElement = doc.get_element_by_id("view").unwrap().dyn_into().unwrap();
    let status = doc.get_element_by_id("status").unwrap();
    let Some(ctx) = canvas.get_context("webgl2").unwrap() else {
        status.set_text_content(Some("WebGL 2 is required."));
        return;
    };
    let ctx: web_sys::WebGl2RenderingContext = ctx.dyn_into().unwrap();
    if ctx
        .get_extension("EXT_color_buffer_float")
        .unwrap()
        .is_none()
    {
        status.set_text_content(Some("Enable hardware acceleration for floating-point HDR."));
        return;
    }
    let g = Context::from_webgl2_context(ctx);
    let stage = Stage::load(&g);
    let bake = program(&g, MESH, include_str!("sun.frag"));
    let shadow = program(&g, MESH, "#version 300 es\nvoid main(){}");
    let gather = program(&g, QUAD, include_str!("gather.frag"));
    let lit = program(&g, MESH, include_str!("lit.frag"));
    let sky = program(&g, QUAD, include_str!("sky.frag"));
    let finish = program(&g, QUAD, include_str!("film.frag"));
    let sun = Target::new(&g, 3072, 3072, Surface::Sun);
    let moving = Target::new(&g, 1536, 1536, Surface::Depth);
    let probes = Target::new(&g, 128, 48 * 32, Surface::Hdr);
    let dir = Vec3::new(-0.68, 0.62, 0.52).normalize();
    let light = Mat4::orthographic_rh_gl(-14., 14., -14., 14., 1., 61.)
        * Mat4::look_at_rh(dir * 31., Vec3::ZERO, Vec3::Y);
    let centre = Vec3::new(-5., 1.65, -1.54);
    let moving_light = Mat4::orthographic_rh_gl(-2.25, 2.25, -2.25, 2.25, 0.1, 12.1)
        * Mat4::look_at_rh(centre + dir * 6., centre, Vec3::Y);
    unsafe {
        g.use_program(Some(shadow));
        matrix(&g, shadow, "vp", moving_light);
        sun.begin(&g);
        g.enable(glow::DEPTH_TEST);
        g.use_program(Some(bake));
        matrix(&g, bake, "vp", light);
        stage.render(&g, bake, Pass::Static);
        probes.begin(&g);
        g.disable(glow::DEPTH_TEST);
        bind(&g, 2, sun.depth);
        bind(&g, 3, sun.color.unwrap());
        bind(&g, 4, sun.normal.unwrap());
        g.use_program(Some(gather));
        matrix(&g, gather, "light", light);
        matrix(&g, gather, "inverseLight", light.inverse());
        g.draw_arrays(glow::TRIANGLES, 0, 3);
        bind(&g, 5, probes.color.unwrap());
        g.use_program(Some(lit));
        matrix(&g, lit, "light", light);
        matrix(&g, lit, "movingLight", moving_light);
        bind(&g, 8, moving.depth);
    }
    let input = Rc::new(RefCell::new(Camera::default()));
    let hash = win.location().hash().unwrap_or_default();
    let (hash, instant) = hash
        .split_once('@')
        .map_or((hash.as_str(), None), |(name, t)| {
            (
                name,
                t.parse::<f32>()
                    .ok()
                    .filter(|t| (0.0..stage.motion.duration()).contains(t)),
            )
        });
    input.borrow_mut().paused = instant.is_some();
    if let Some(index) = [
        "#wei",
        "#luo",
        "#bao",
        "#shen",
        "#han",
        "#gu",
        "#bridge",
        "#portrait",
        "#drill",
    ]
    .iter()
    .position(|name| *name == hash)
    {
        input.borrow_mut().focus(index);
        let _ = doc
            .get_element_by_id("help")
            .unwrap()
            .class_list()
            .add_1("hidden");
    }
    for name in ["keydown", "keyup"] {
        let input = input.clone();
        let help = doc.get_element_by_id("help").unwrap();
        let cb = Closure::<dyn Fn(KeyboardEvent)>::new(move |e: KeyboardEvent| {
            let mut cam = input.borrow_mut();
            let key = e.code();
            if name == "keyup" {
                cam.keys.remove(&key);
                return;
            }
            if e.repeat() {
                return;
            }
            if key == "Space" {
                cam.paused = !cam.paused;
            }
            if key == "KeyH" {
                let _ = help.class_list().toggle("hidden");
            }
            if key == "KeyG" {
                cam.gi = !cam.gi;
            }
            if let Some(i) = key
                .strip_prefix("Digit")
                .and_then(|s| s.parse::<usize>().ok())
                .filter(|n| (1..=9).contains(n))
            {
                cam.focus(i - 1);
            }
            cam.keys.insert(key);
        });
        win.add_event_listener_with_callback(name, cb.as_ref().unchecked_ref())
            .unwrap();
        cb.forget();
    }
    let reset = input.clone();
    let blur = Closure::<dyn Fn()>::new(move || reset.borrow_mut().keys.clear());
    win.add_event_listener_with_callback("blur", blur.as_ref().unchecked_ref())
        .unwrap();
    blur.forget();
    let view = canvas.clone();
    let help = doc.get_element_by_id("help").unwrap();
    let click = Closure::<dyn Fn()>::new(move || {
        view.request_pointer_lock();
        let _ = help.class_list().add_1("hidden");
    });
    canvas.set_onclick(Some(click.as_ref().unchecked_ref()));
    click.forget();
    let mouse = input.clone();
    let motion = Closure::<dyn Fn(MouseEvent)>::new(move |e: MouseEvent| {
        if doc.pointer_lock_element().is_some() || e.buttons() == 1 {
            let mut cam = mouse.borrow_mut();
            cam.yaw += e.movement_x() as f32 * 0.002;
            cam.pitch = (cam.pitch - e.movement_y() as f32 * 0.002).clamp(-1.52, 1.52);
        }
    });
    canvas.set_onmousemove(Some(motion.as_ref().unchecked_ref()));
    motion.forget();
    status.set_text_content(Some("Click to look  ·  WASD walk  ·  1–6 champions  ·  7 bridge  ·  8 portrait  ·  9 drill  ·  Space pause  ·  C crouch  ·  G bounce light  ·  H hide  ·  Esc release"));
    // tools/opens.sh waits for these words.
    web_sys::console::info_1(&"Jade Ford is ready".into());
    let mut hdr = None::<Target>;
    let mut prev = 0.;
    let mut seconds = instant.unwrap_or(0.);
    let mut dirty = true;
    let mut exposure = 1.;
    let frame = Rc::new(RefCell::new(None::<Closure<dyn FnMut(f64)>>));
    let next = frame.clone();
    *frame.borrow_mut() = Some(Closure::new(move |ms: f64| unsafe {
        let win = web_sys::window().unwrap();
        let dt = ((ms - prev) as f32 * 0.001).clamp(0., 0.05);
        prev = ms;
        let mut cam = input.borrow_mut();
        let (eye, look) = cam.step(dt);
        let scale = win
            .device_pixel_ratio()
            .min(1920. / canvas.client_width().max(1) as f64);
        let w = (canvas.client_width() as f64 * scale).max(1.) as i32;
        let h = (canvas.client_height() as f64 * scale).max(1.) as i32;
        if hdr.is_none() || canvas.width() != w as u32 || canvas.height() != h as u32 {
            canvas.set_width(w as u32);
            canvas.set_height(h as u32);
            if let Some(t) = hdr.take() {
                t.delete(&g);
            }
            hdr = Some(Target::new(&g, w, h, Surface::Hdr));
        }
        let target = hdr.as_ref().unwrap();
        if !cam.paused {
            seconds = (seconds + dt) % stage.motion.duration();
            dirty = true;
        }
        if dirty {
            let pose = stage.motion.sample(seconds);
            for p in [lit, shadow] {
                g.use_program(Some(p));
                g.uniform_matrix_4_f32_slice(
                    g.get_uniform_location(p, "bones[0]").as_ref(),
                    false,
                    &pose,
                );
            }
            moving.begin(&g);
            g.enable(glow::DEPTH_TEST);
            stage.render(&g, shadow, Pass::Moving);
            g.disable(glow::DEPTH_TEST);
            dirty = false;
        }
        target.begin(&g);
        let vp = Mat4::perspective_rh_gl(cam.fov, w as f32 / h as f32, 0.032, 240.)
            * Mat4::look_to_rh(eye, look, Vec3::Y);
        for p in [sky, lit] {
            g.use_program(Some(p));
            g.uniform_3_f32_slice(g.get_uniform_location(p, "eye").as_ref(), &eye.to_array());
            g.uniform_1_f32(
                g.get_uniform_location(p, "time").as_ref(),
                ms as f32 * 0.001,
            );
            if p == sky {
                matrix(&g, p, "inverseVP", vp.inverse());
                g.draw_arrays(glow::TRIANGLES, 0, 3);
            } else {
                matrix(&g, p, "vp", vp);
                g.uniform_1_f32(
                    g.get_uniform_location(p, "gi").as_ref(),
                    if cam.gi { 1. } else { 0. },
                );
                g.enable(glow::DEPTH_TEST);
                stage.render(&g, p, Pass::Lit);
                g.disable(glow::DEPTH_TEST);
            }
        }
        g.bind_framebuffer(glow::FRAMEBUFFER, None);
        g.use_program(Some(finish));
        bind(&g, 6, target.color.unwrap());
        bind(&g, 7, target.depth);
        exposure +=
            (1.05 - 0.46 * look.y.max(0.) - 0.34 * dir.dot(look).max(0.).powi(6) - exposure)
                * (1. - (-dt * 2.).exp());
        g.uniform_1_f32(
            g.get_uniform_location(finish, "exposure").as_ref(),
            exposure,
        );
        g.draw_arrays(glow::TRIANGLES, 0, 3);
        win.request_animation_frame(next.borrow().as_ref().unwrap().as_ref().unchecked_ref())
            .unwrap();
    }));
    win.request_animation_frame(frame.borrow().as_ref().unwrap().as_ref().unchecked_ref())
        .unwrap();
}
