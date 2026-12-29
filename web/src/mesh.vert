#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 tex;
layout(location=3) in vec3 color;
layout(location=4) in vec3 finish;
layout(location=5) in vec4 indices;
layout(location=6) in vec4 weights;
uniform mat4 bones[60];
out vec3 rest;
uniform mat4 vp;
uniform int material;
uniform float time;
out vec2 uv;
out vec3 p,n,tint,coat;
void main(){
    p=position;
    rest=position;
    n=normal;
    if(material==0 || material==10){
        ivec4 b=ivec4(indices);
        mat4 skin=bones[b.x]*weights.x+bones[b.y]*weights.y+
                  bones[b.z]*weights.z+bones[b.w]*weights.w;
        p=(skin*vec4(position,1.)).xyz;
        n=mat3(skin)*normal;
        // Conform the soles to the bridge without bending equipment.
        float arch=.51*(cos(p.x*3.141593/10.6)-cos(-5.*3.141593/10.6));
        p.y+=arch*(1.-smoothstep(.12,.50,position.y));
    } else if(material<6){
        float chest=smoothstep(1.35,2.5,p.y);
        p.y+=chest*.008*sin(time*2.1+float(material%10));
    }
    uv=tex;
    tint=color;
    coat=finish;
    gl_Position=vp*vec4(p,1.);
}
