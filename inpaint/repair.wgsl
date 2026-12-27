// MIT · Model4Agent. Inputs are immutable, including on loss/retry.
struct Geometry { width:u32, height:u32, fallback:u32, unused:u32 }
@group(0) @binding(0) var<storage, read> source:array<u32>;
@group(0) @binding(1) var<storage, read> gap:array<u32>;
@group(0) @binding(2) var<storage, read> weights:array<f32>;
@group(0) @binding(3) var<storage, read_write> dst:array<u32>;
@group(0) @binding(4) var<uniform> dim:Geometry;
fn ray(pos:vec2i,dir:vec2i) -> vec2u {
  var k=1u;
  loop {
    let p=pos+dir*i32(k);
    if(any(p<vec2i(0)) || p.x>=i32(dim.width) || p.y>=i32(dim.height)){break;}
    let i=u32(p.y)*dim.width+u32(p.x);
    if(gap[i]==0u){return vec2u(i,k);}
    k+=gap[i];
  }
  return vec2u(0);
}
fn distance4(v:vec4f) -> f32 {
  let a=abs(v);
  return max(max(a.x,a.y),max(a.z,a.w));
}
@compute @workgroup_size(8,8)
fn repair(@builtin(global_invocation_id) gid:vec3u){
  if(gid.x>=dim.width || gid.y>=dim.height){return;}
  let i=gid.y*dim.width+gid.x;
  if(gap[i]==0u){dst[i]=source[i];return;}
  let pos=vec2i(gid.xy);
  var c:array<vec4f,4>;
  var aux:array<vec4f,4>;
  var donor=unpack4x8unorm(source[dim.fallback]);
  var dirs=array<vec2i,4>(vec2i(1,0),vec2i(0,1),vec2i(1,1),vec2i(1,-1));
  for(var d=0;d<4;d++){
    var a=ray(pos,-dirs[d]);
    var b=ray(pos,dirs[d]);
    if(a.y==0u && b.y==0u){aux[d]=vec4f(0,0,0,2);continue;}
    let single=select(0.,1.,a.y==0u || b.y==0u);
    if(a.y==0u){a=b;}
    if(b.y==0u){b=a;}
    let l=unpack4x8unorm(source[a.x]);
    let r=unpack4x8unorm(source[b.x]);
    let span=f32(a.y+b.y);
    c[d]=(f32(b.y)*l+f32(a.y)*r)/span;
    aux[d]=vec4f(distance4(l-r),abs(f32(a.y)-f32(b.y))/span,span/(span+24.),single);
    donor=c[d];
  }
  for(var d=0;d<4;d++){
    if(aux[d].w==2.){c[d]=donor;aux[d]=vec4f(0,0,1,1);}
  }
  var scores:vec4f;
  for(var d=0;d<4;d++){
    var near=1.;
    var total=0.;
    for(var k=0;k<4;k++){
      if(k!=d){
        let delta=distance4(c[k]-c[d]);
        near=min(near,delta);
        total+=delta;
      }
    }
    let a=aux[d];
    let x=vec4f(a.x,sqrt(a.x),a.y,a.z);
    let y=vec4f(a.w,near,total/3.,select(0.,1.,d>=2));
    var score=0.;
    for(var j=0;j<120;j+=10){
      let wx=vec4f(weights[j],weights[j+1],weights[j+2],weights[j+3]);
      let wy=vec4f(weights[j+4],weights[j+5],weights[j+6],weights[j+7]);
      let v=dot(x,wx)+dot(y,wy)+weights[j+8];
      score+=weights[j+9]*v/(1.+abs(v));
    }
    scores[d]=score;
  }
  let hi=max(max(scores.x,scores.y),max(scores.z,scores.w));
  let e=exp(scores-vec4f(hi));
  dst[i]=pack4x8unorm((e.x*c[0]+e.y*c[1]+e.z*c[2]+e.w*c[3])/dot(e,vec4f(1)));
}
