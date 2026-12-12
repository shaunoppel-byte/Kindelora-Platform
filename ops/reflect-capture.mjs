// Isolated browser capture candidate. No network, persistence, transcription or public route.
export function createCapture({mediaDevices,Recorder,setTimer=setTimeout,clearTimer=clearTimeout,maxBytes=8*1024*1024,maxMs=5*60*1000}){
  let phase='idle',generation=0,stream=null,recorder=null,chunks=[],size=0,timer=null,finish=null;
  const snapshot=()=>Object.freeze({phase,bytes:size});
  function release(){if(timer!==null){clearTimer(timer);timer=null;}const r=recorder;recorder=null;if(r){r.ondataavailable=null;r.onstop=null;r.onerror=null;try{if(r.state!=='inactive')r.stop();}catch{}}const s=stream;stream=null;if(s)for(const track of s.getTracks())try{track.stop();}catch{}chunks=[];size=0;}
  function cancel(){generation++;const pending=finish;finish=null;release();phase='idle';pending?.reject(Error('Capture cancelled'));}
  function fail(g){if(g===generation)cancel();}
  return Object.freeze({snapshot,cancel,
    async start({consent=false}={}){
      if(phase!=='idle'||consent!==true||typeof mediaDevices?.getUserMedia!=='function'||typeof Recorder!=='function')throw Error('Recording unavailable');
      const g=++generation;phase='requesting';let acquired;
      try{acquired=await mediaDevices.getUserMedia({audio:true,video:false});if(g!==generation){for(const track of acquired.getTracks())track.stop();throw Error('Capture cancelled');}stream=acquired;const r=new Recorder(stream);recorder=r;
        r.ondataavailable=e=>{if(g!==generation||!['recording','stopping'].includes(phase))return;const b=e.data;if(!(b instanceof Blob))return fail(g);if(size+b.size>maxBytes)return fail(g);if(b.size){chunks.push(b);size+=b.size;}};
        r.onerror=()=>fail(g);
        r.onstop=()=>{if(g!==generation)return;if(phase!=='stopping'||!finish||!size){fail(g);return;}const pending=finish;finish=null;const blob=new Blob(chunks,{type:r.mimeType||''});release();phase='idle';pending.resolve(blob);};
        r.start(250);phase='recording';timer=setTimer(()=>fail(g),maxMs);return snapshot();
      }catch{if(g===generation)cancel();throw Error('Recording unavailable');}
    },
    stop(){if(phase!=='recording')return Promise.reject(Error('Recording unavailable'));phase='stopping';return new Promise((resolve,reject)=>{finish={resolve,reject};try{recorder.stop();}catch{cancel();}});}
  });
}
