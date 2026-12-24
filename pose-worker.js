'use strict';

// Keep the SDK and its optional telemetry off the network except for these
// two immutable local inputs. Never transfer a camera frame back to the page.
const root = new URL('./vision/', self.location.href);
const files = new Set(['pose.task','vision_wasm_internal.wasm'].map(name=>new URL(name,root).href));
const read = self.fetch.bind(self);
self.fetch = (input, options) => {
  const request = new Request(input,options);
  if (request.method!=='GET' || !files.has(request.url)) return Promise.reject(new Error('Local assets only'));
  return read(request,{redirect:'error'});
};

async function load() {
  importScripts('./vision/vision_bundle.js');
  const wasm = await Vision.FilesetResolver.forVisionTasks(root.href.slice(0,-1));
  const task = await Vision.PoseLandmarker.createFromOptions(wasm,{
    baseOptions:{modelAssetPath:new URL('pose.task',root).href,delegate:'CPU'},
    canvas:new OffscreenCanvas(2,2), runningMode:'VIDEO', numPoses:2
  });
  const upper=[0,11,12,13,14,15,16,23,24];
  const full=[...upper,25,26,27,28,29,30,31,32];
  self.onmessage = ({data:{frame,stamp,lift}}) => {
    try {
      const result = task.detectForVideo(frame,stamp);
      const points = result.landmarks.length===1 ? result.landmarks[0] : null;
      self.postMessage({points:points && (lift?full:upper).map(i=>{
        const {x,y,visibility}=points[i];
        return [x,y,visibility];
      }), multiple:result.landmarks.length>1});
      result.close();
    } catch { self.postMessage({failed:true}); }
  };
  self.postMessage({ready:true});
}
load().catch(()=>self.postMessage({failed:true}));
