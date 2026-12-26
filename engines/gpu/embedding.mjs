// Model4Agent | MIT. The original WASM lacks GatherBlockQuantized.
// Gather only the requested int4 rows, unpack both nibbles and apply
// the quantization zero point and scale for each block of 32 values.
// External tensors reference the original verified model data file.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {onnx}=require('../../node_modules/onnxruntime-web/lib/onnxjs/ort-schema/protobuf/onnx.js');

export function embeddingGraph(){
  const graph={name:'glm_q4_gather',node:[],initializer:[],input:[],output:[]};
  const dim=n=>typeof n==='string'?{dimParam:n}:{dimValue:n};
  const v=(name,elemType,dims)=>({name,type:{tensorType:{elemType,shape:{dim:dims.map(dim)}}}});
  const shape=['batch_size','sequence_length'];
  graph.input.push(v('input_ids',7,shape));
  graph.output.push(v('inputs_embeds',1,[...shape,1536]));
  for(const [name,dataType,cols,offset,length] of [['Q',2,768,0,45613056],['S',1,48,45613056,11403264],['Z',2,24,57016320,1425408]]){
   const meta={location:'embed_tokens_q4.onnx_data',offset,length};
   graph.initializer.push({name,dataType,dims:[59392,cols],dataLocation:1,externalData:Object.entries(meta).map(([key,value])=>({key,value:String(value)}))});
  }
  function node(opType,input,out,attrs={}){
   graph.node.push({opType,input,output:[out],attribute:Object.entries(attrs).map(([name,i])=>({name,i,type:2}))});return out
  }
  for(const [name,int64Data] of Object.entries({axes:[-1],shapeQ:[0,0,48,32],shapeZ:[0,0,48,1],shapeFinal:[0,0,1536]})){
   graph.initializer.push({name,dataType:7,dims:[int64Data.length],int64Data});
  }
  graph.initializer.push({name:'base',dataType:6,dims:[1],int32Data:[16]});
  for(const x of ['Q','Z','S']){
   node('Gather',[x,'input_ids'],x+'0',{axis:0});
   if(x==='S') {node('Unsqueeze',[x+'0','axes'],x+'F');continue}
   node('Cast',[x+'0'],x+'1',{to:6});
   node('Mod',[x+'1','base'],x+'low');
   node('Div',[x+'1','base'],x+'high');
   node('Unsqueeze',[x+'low','axes'],x+'2');
   node('Unsqueeze',[x+'high','axes'],x+'3');
   node('Concat',[x+'2',x+'3'],x+'4',{axis:-1});
   node('Reshape',[x+'4','shape'+x],x+'5');
   node('Cast',[x+'5'],x+'F',{to:1});
  }
  node('Sub',['QF','ZF'],'values');
  node('Mul',['values','SF'],'scaled');
  node('Reshape',['scaled','shapeFinal'],'inputs_embeds');
  const model=onnx.ModelProto.fromObject({irVersion:10,opsetImport:[{domain:'',version:21}],graph});
  const err=onnx.ModelProto.verify(model);if(err)throw Error(err);
  return Buffer.from(onnx.ModelProto.encode(model).finish());
}
