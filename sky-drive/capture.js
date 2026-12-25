class Frames extends AudioWorkletProcessor{
  constructor(){
    super();
    this.buf=new Float32Array(1024);
    this.n=0;
  }
  process(inputs){
    const input=inputs[0]?.[0];
    if(input)for(const sample of input){
      this.buf[this.n++]=sample;
      if(this.n===1024){
        this.port.postMessage(this.buf);
        this.n=0;
      }
    }
    return true;
  }
}
registerProcessor('sky-input',Frames);
