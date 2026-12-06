"""Matched 400 ms loudness and full-file band RMS via ffmpeg (no FFT proxy)."""
import json, re, subprocess, sys
from pathlib import Path

def measure(path):
    def run(filters):
        r = subprocess.run(['ffmpeg','-hide_banner','-nostats','-v','verbose','-i',str(path),'-af',filters,'-f','null','-'],capture_output=True,text=True,check=True)
        return r.stderr
    log=run('apad=pad_dur=3,ebur128=peak=true:framelog=verbose')
    bands={}
    for lo,hi in [(30,80),(80,150)]:
        s=run(f'aresample=48000,highpass=f={lo}:p=2,lowpass=f={hi}:p=2,astats=metadata=0:reset=0')
        bands[f'{lo}-{hi}Hz']=float(re.findall(r'RMS level dB: ([-\d.]+)',s)[-1])
    return {'momentaryMaxLUFS':max(map(float,re.findall(r' M:\s*(-?[\d.]+)',log))), 'truePeakDbTP':float(re.findall(r'Peak:\s*(-?[\d.]+) dBFS',log)[-1]),'integratedLUFS':float(re.findall(r'I:\s*(-?[\d.]+) LUFS',log)[-1]),'bandRmsDbFS':bands}
if __name__=='__main__':
    result={p:measure(p) for p in sys.argv[2:]}
    Path(sys.argv[1]).write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result,indent=2))
