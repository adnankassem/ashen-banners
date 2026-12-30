use glam::Mat4;
use glow::*;
const FIBRES: i32 = 10;
pub struct Draw {
    vao: VertexArray,
    count: i32,
    material: i32,
}
pub enum Pass {
    Static,
    Moving,
    Lit,
}
pub struct Stage {
    pub motion: crate::motion::Motion,
    draws: Vec<Draw>,
    maps: Vec<Texture>,
}
fn take<'a>(data: &mut &'a [u8], n: usize) -> &'a [u8] {
    let (head, tail) = data.split_at(n);
    *data = tail;
    head
}
fn word(data: &mut &[u8]) -> i32 {
    i32::from_le_bytes(take(data, 4).try_into().unwrap())
}

pub fn bind(g: &Context, slot: u32, t: Texture) {
    unsafe {
        g.active_texture(TEXTURE0 + slot);
        g.bind_texture(TEXTURE_2D, Some(t));
    }
}
fn map(g: &Context, data: &mut &[u8], normal: bool) -> Texture {
    unsafe {
        let size = word(data) as usize;
        let len = word(data) as usize;
        let src = take(data, len);
        let (channels, format, internal) = if normal {
            (2, RG, RG8)
        } else {
            (4, RGBA, SRGB8_ALPHA8)
        };
        let mut pixels = vec![0; size * size * channels];
        let stride = size * channels;
        let block = if normal { 16 } else { 8 };
        for (i, bc) in src.chunks_exact(block).take(size * size / 16).enumerate() {
            let dst = &mut pixels[(i / (size / 4) * stride + i % (size / 4) * channels) * 4..];
            if normal {
                bcdec_rs::bc5(bc, dst, stride, false)
            } else {
                bcdec_rs::bc1(bc, dst, stride)
            }
        }
        let tex = g.create_texture().unwrap();
        bind(g, 0, tex);
        g.tex_image_2d(
            TEXTURE_2D,
            0,
            internal as i32,
            size as i32,
            size as i32,
            0,
            format,
            UNSIGNED_BYTE,
            PixelUnpackData::Slice(Some(&pixels)),
        );
        g.generate_mipmap(TEXTURE_2D);
        tex
    }
}
impl Stage {
    pub fn load(g: &Context) -> Self {
        unsafe {
            let mut data = &include_bytes!("../../build/ford.bin")[..];
            let motion = crate::motion::Motion::read(&mut data);
            let mut maps = vec![];
            let mut draws = vec![];
            while !data.is_empty() {
                let material = word(&mut data);
                let vertices = word(&mut data);
                let stride = if matches!(material, 0 | FIBRES) {
                    64
                } else {
                    56
                };
                let count = word(&mut data);
                let vao = g.create_vertex_array().unwrap();
                g.bind_vertex_array(Some(vao));
                for (target, n) in [
                    (ARRAY_BUFFER, vertices * stride),
                    (ELEMENT_ARRAY_BUFFER, count * 4),
                ] {
                    let buffer = g.create_buffer().unwrap();
                    g.bind_buffer(target, Some(buffer));
                    g.buffer_data_u8_slice(target, take(&mut data, n as usize), STATIC_DRAW);
                }
                for (i, (offset, n)) in [(0, 3), (12, 3), (24, 2), (32, 3), (44, 3)]
                    .into_iter()
                    .enumerate()
                {
                    g.enable_vertex_attrib_array(i as u32);
                    g.vertex_attrib_pointer_f32(i as u32, n, FLOAT, false, stride, offset);
                }
                if stride == 64 {
                    for (slot, offset) in [(5, 56), (6, 60)] {
                        g.enable_vertex_attrib_array(slot);
                        g.vertex_attrib_pointer_f32(
                            slot,
                            4,
                            UNSIGNED_BYTE,
                            slot == 6,
                            stride,
                            offset,
                        );
                    }
                }
                draws.push(Draw {
                    vao,
                    count,
                    material,
                });
                if material < 6 {
                    for _ in 0..if material == 5 { 4 } else { 1 } {
                        maps.push(map(g, &mut data, false));
                        maps.push(map(g, &mut data, true));
                    }
                }
            }
            g.bind_vertex_array(None);
            // Blend the tapered strands after all opaque surfaces have written depth.
            draws.sort_by_key(|draw| draw.material == FIBRES);
            Self {
                maps,
                draws,
                motion,
            }
        }
    }
    pub fn render(&self, g: &Context, p: Program, pass: Pass) {
        unsafe {
            let loc = g.get_uniform_location(p, "material");
            for d in &self.draws {
                if match pass {
                    Pass::Static => matches!(d.material, 0 | FIBRES),
                    Pass::Moving => d.material != 0,
                    Pass::Lit => false,
                } {
                    continue;
                }
                if d.material < 8 || d.material == 9 {
                    let atlas = if d.material == 9 { 8 } else { d.material };
                    for i in 0..2 {
                        bind(g, i, self.maps[(atlas * 2 + i as i32) as usize]);
                    }
                }
                if d.material == FIBRES {
                    g.enable(BLEND);
                    g.blend_func(SRC_ALPHA, ONE_MINUS_SRC_ALPHA);
                    g.depth_mask(false);
                }
                g.uniform_1_i32(loc.as_ref(), d.material);
                g.bind_vertex_array(Some(d.vao));
                g.draw_elements(TRIANGLES, d.count, UNSIGNED_INT, 0);
                if d.material == FIBRES {
                    g.disable(BLEND);
                    g.depth_mask(true);
                }
            }
            g.bind_vertex_array(None);
        }
    }
}
pub fn program(g: &Context, v: &str, f: &str) -> Program {
    unsafe {
        let p = g.create_program().unwrap();
        for (kind, src) in [(VERTEX_SHADER, v), (FRAGMENT_SHADER, f)] {
            let s = g.create_shader(kind).unwrap();
            g.shader_source(s, src);
            g.compile_shader(s);
            assert!(
                g.get_shader_compile_status(s),
                "{}",
                g.get_shader_info_log(s)
            );
            g.attach_shader(p, s);
            g.delete_shader(s);
        }
        g.link_program(p);
        assert!(
            g.get_program_link_status(p),
            "{}",
            g.get_program_info_log(p)
        );
        g.use_program(Some(p));
        for (i, key) in [
            "paint",
            "bumps",
            "sunDepth",
            "flux",
            "face",
            "bounce",
            "hdr",
            "depth",
            "movingDepth",
        ]
        .iter()
        .enumerate()
        {
            g.uniform_1_i32(g.get_uniform_location(p, key).as_ref(), i as i32);
        }
        p
    }
}
pub fn matrix(g: &Context, p: Program, key: &str, m: Mat4) {
    unsafe {
        g.uniform_matrix_4_f32_slice(
            g.get_uniform_location(p, key).as_ref(),
            false,
            &m.to_cols_array(),
        );
    }
}
pub enum Surface {
    Sun,
    Depth,
    Hdr,
}
pub struct Target {
    f: Framebuffer,
    pub color: Option<Texture>,
    pub depth: Texture,
    pub normal: Option<Texture>,
    w: i32,
    h: i32,
}
impl Target {
    pub fn new(g: &Context, w: i32, h: i32, surface: Surface) -> Self {
        let sun = matches!(surface, Surface::Sun);
        unsafe {
            let f = g.create_framebuffer().unwrap();
            g.bind_framebuffer(FRAMEBUFFER, Some(f));
            let attach = |slot, format| {
                let t = g.create_texture().unwrap();
                bind(g, 0, t);
                g.tex_storage_2d(TEXTURE_2D, 1, format, w, h);
                for param in [TEXTURE_MAG_FILTER, TEXTURE_MIN_FILTER] {
                    g.tex_parameter_i32(
                        TEXTURE_2D,
                        param,
                        if sun || (slot == DEPTH_ATTACHMENT && !matches!(surface, Surface::Depth)) {
                            NEAREST
                        } else {
                            LINEAR
                        } as i32,
                    );
                }
                for param in [TEXTURE_WRAP_S, TEXTURE_WRAP_T] {
                    g.tex_parameter_i32(TEXTURE_2D, param, CLAMP_TO_EDGE as i32);
                }
                g.framebuffer_texture_2d(FRAMEBUFFER, slot, TEXTURE_2D, Some(t), 0);
                t
            };
            let color = if matches!(surface, Surface::Depth) {
                g.draw_buffers(&[NONE]);
                g.read_buffer(NONE);
                None
            } else {
                Some(attach(COLOR_ATTACHMENT0, RGBA16F))
            };
            let depth = attach(DEPTH_ATTACHMENT, DEPTH_COMPONENT24);
            if matches!(surface, Surface::Depth) {
                g.tex_parameter_i32(
                    TEXTURE_2D,
                    TEXTURE_COMPARE_MODE,
                    COMPARE_REF_TO_TEXTURE as i32,
                );
            }
            let normal = sun.then(|| attach(COLOR_ATTACHMENT1, RGBA8));
            if sun {
                g.draw_buffers(&[COLOR_ATTACHMENT0, COLOR_ATTACHMENT1]);
            }
            assert_eq!(
                g.check_framebuffer_status(FRAMEBUFFER),
                FRAMEBUFFER_COMPLETE
            );
            Self {
                f,
                color,
                depth,
                normal,
                w,
                h,
            }
        }
    }
    pub fn begin(&self, g: &Context) {
        unsafe {
            g.bind_framebuffer(FRAMEBUFFER, Some(self.f));
            g.viewport(0, 0, self.w, self.h);
            g.clear(COLOR_BUFFER_BIT | DEPTH_BUFFER_BIT);
        }
    }
    pub fn delete(self, g: &Context) {
        unsafe {
            g.delete_framebuffer(self.f);
            if let Some(t) = self.color {
                g.delete_texture(t);
            }
            g.delete_texture(self.depth);
            if let Some(t) = self.normal {
                g.delete_texture(t);
            }
        }
    }
}
