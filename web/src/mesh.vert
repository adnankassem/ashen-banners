#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 tex;
layout(location=3) in vec3 color;
layout(location=4) in vec3 finish;
uniform mat4 vp;
uniform int material;
uniform float time;
out vec2 uv;
out vec3 p,n,tint,coat;
void main(){
    p=position;
    if(material<6){
        float chest=smoothstep(1.35,2.5,p.y);
        p.y+=chest*.008*sin(time*2.1+float(material));
    }
    n=normal;
    uv=tex;
    tint=color;
    coat=finish;
    gl_Position=vp*vec4(p,1.);
}
