use glam::Vec3;
use std::collections::HashSet;
pub(super) struct Camera {
    x: f32,
    z: f32,
    pub(super) fov: f32,
    pub(super) yaw: f32,
    pub(super) pitch: f32,
    height: f32,
    phase: f32,
    pub(super) paused: bool,
    pub(super) gi: bool,
    pub(super) keys: HashSet<String>,
}
impl Default for Camera {
    fn default() -> Self {
        Self {
            x: -4.62,
            z: -0.12,
            fov: 1.03,
            yaw: -0.25,
            pitch: -0.13,
            height: 1.57,
            phase: 0.,
            gi: true,
            paused: false,
            keys: HashSet::new(),
        }
    }
}
impl Camera {
    pub(super) fn focus(&mut self, i: usize) {
        self.fov = 1.03;
        if i == 8 {
            self.x = -4.08;
            self.z = 1.03;
            self.pitch = -0.16;
            self.yaw = -0.49;
            self.fov = 1.13;
            return;
        }
        if i == 7 {
            self.x = -4.73;
            self.z = -0.55;
            self.pitch = 0.038;
            self.yaw = -0.32;
            self.fov = 0.48;
            return;
        }
        if i == 6 {
            self.x = -8.4;
            self.z = 0.2;
            self.pitch = -0.035;
            self.yaw = 1.57;
            return;
        }
        self.x = (i / 2) as f32 * 5. - 5.;
        self.z = 0.;
        self.yaw = if i.is_multiple_of(2) {
            0.
        } else {
            std::f32::consts::PI
        };
        self.pitch = -0.12;
    }
    pub(super) fn step(&mut self, dt: f32) -> (Vec3, Vec3) {
        let key = |k: &str| self.keys.contains(k) as i32 as f32;
        self.yaw += (key("ArrowRight") - key("ArrowLeft")) * dt * 1.65;
        self.pitch = (self.pitch + (key("ArrowUp") - key("ArrowDown")) * dt).clamp(-1.52, 1.52);
        let (s, c) = self.yaw.sin_cos();
        let forward = Vec3::new(s, 0., -c);
        let delta = (forward * (key("KeyW") - key("KeyS"))
            + Vec3::new(c, 0., s) * (key("KeyD") - key("KeyA")))
        .normalize_or_zero()
            * dt
            * (2.1 + key("ShiftLeft") * 1.8);
        let mut pos = Vec3::new(self.x, 0., self.z) + delta;
        for x in [-5., 0., 5.] {
            for z in [-1.54, 1.54] {
                let d = pos - Vec3::new(x, 0., z);
                pos += d.normalize_or_zero() * (0.64 - d.length()).max(0.);
            }
        }
        self.x = pos.x.clamp(-9.8, 9.8);
        self.z = pos.z.clamp(-2.87, 2.87);
        self.phase += delta.length() * 5.;
        self.height += (1.57 - key("KeyC") * 0.58 - self.height) * (1. - (-dt * 9.).exp());
        let y = self.height
            + 0.045
            + 0.51 * (1. + (self.x * std::f32::consts::PI / 10.6).cos())
            + self.phase.sin() * 0.013;
        (
            Vec3::new(self.x, y, self.z),
            forward * self.pitch.cos() + Vec3::Y * self.pitch.sin(),
        )
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn leaving_portrait_restores_wide_lens() {
        let mut cam = Camera::default();
        let wide = cam.fov;
        assert!(!cam.paused);
        cam.focus(7);
        let (eye, direction) = cam.step(0.);
        assert!(cam.fov < wide && direction.y > 0.);
        assert!((eye.z + 1.54).abs() > 0.64);
        for i in 0..7 {
            cam.focus(7);
            cam.focus(i);
            assert_eq!(cam.fov, wide);
        }
    }

    use super::*;

    #[test]
    fn stops_before_every_champion() {
        // View shortcuts preserve the current lighting comparison.
        let mut cam = Camera::default();
        cam.keys.insert("KeyW".into());
        for i in 0usize..6 {
            cam.gi = i.is_multiple_of(2);
            cam.focus(i);
            assert_eq!(cam.gi, i.is_multiple_of(2));
            for _ in 0..60 {
                cam.step(0.016);
            }
            assert!((cam.z.abs() - 0.9).abs() < 0.001);
            assert_eq!(cam.z < 0., i.is_multiple_of(2));
        }
    }

    #[test]
    fn crossing_the_arch_keeps_eye_height_and_stops_at_the_end() {
        let mut cam = Camera::default();
        cam.focus(6);
        cam.keys.insert("KeyW".into());
        let (start, _) = cam.step(0.);
        for _ in 0..80 {
            cam.step(0.05);
        }
        let (middle, _) = cam.step(0.);
        assert!((middle.y - 2.635).abs() < 0.02);
        assert!(middle.y > start.y + 0.8);
        for _ in 0..120 {
            cam.step(0.05);
        }
        assert_eq!(cam.x, 9.8);
    }
}
