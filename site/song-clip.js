// Bound decoded audio before loading a full song into memory on a phone.
function audioDuration(file) {
  return new Promise((resolve,reject) => {
    const media=document.createElement("audio"), url=URL.createObjectURL(file);
    function finish(err) {
      const duration=media.duration;
      clearTimeout(timer); media.onloadedmetadata=media.onerror=null;
      media.removeAttribute("src"); media.load(); URL.revokeObjectURL(url);
      if (err) reject(new Error(err)); else resolve(duration);
    }
    const timer=setTimeout(()=>finish("Could not read the file duration. Try exporting it as WAV."),10000);
    media.preload="metadata"; media.onloadedmetadata=()=>finish(); media.onerror=()=>finish("This browser cannot read that recording. Try WAV, MP3 or M4A.");
    media.src=url;
  });
}
export async function importVocal(file) {
  if (file.size > 50*1024*1024) throw new Error("Choose a vocal recording smaller than 50 MiB.");
  const duration=await audioDuration(file);
  if (!(duration>0 && duration<=480)) throw new Error("Choose a vocal recording with a known duration of up to eight minutes.");
  const ctx=new OfflineAudioContext(1,1,24000);
  const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
  if (!(buffer.duration>0 && buffer.duration<=480)) throw new Error("Decoded recording exceeds eight minutes or is empty.");
  const samples=new Float32Array(buffer.length);
  for (let c=0;c<buffer.numberOfChannels;c++) {
    const channel=buffer.getChannelData(c);
    for (let i=0;i<samples.length;i++) samples[i]+=channel[i]/buffer.numberOfChannels;
  }
  return {samples,rate:buffer.sampleRate,duration:buffer.duration};
}

export async function showWaveform(container, clip, change) {
  const [{default:WaveSurfer},{default:Regions}] = await Promise.all([
    import("./vendor/waveform/wavesurfer.esm.js"), import("./vendor/waveform/plugins/regions.esm.js")
  ]);
  const regions=Regions.create();
  const ws=WaveSurfer.create({container,plugins:[regions],interact:false,height:74,
    cursorWidth:0,waveColor:"#547d6b",normalize:true,barWidth:2});
  try {
    // Display peaks only. All listening uses the existing Web Audio playback route.
    const length=Math.min(8000,clip.samples.length), peaks=new Float32Array(length);
    for (let i=0;i<clip.samples.length;i++) {
      const j=Math.floor(i*length/clip.samples.length);
      if (Math.abs(clip.samples[i])>Math.abs(peaks[j])) peaks[j]=clip.samples[i];
    }
    await ws.load("",[peaks],clip.duration);
    const region=regions.addRegion({start:clip.start,end:clip.end,drag:true,resize:true,
      minLength:Math.min(.1,clip.duration),color:"rgba(45,133,98,.24)"});
    regions.on("region-updated",r=>change(r.start,r.end));
    return {set:(start,end)=>region.setOptions({start,end}),destroy:()=>ws.destroy()};
  } catch (e) {ws.destroy();throw e;}
}
