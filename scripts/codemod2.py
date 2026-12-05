import re,glob
files=glob.glob('src/components/**/*.jsx',recursive=True)+glob.glob('src/pages/**/*.jsx',recursive=True)+['src/App.jsx']
EXC={'Enter','Escape','Tab','Backspace','Delete','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','FITORA','Manrope','Inter','Free'}
LIT=re.compile(r"""(?<![\w.$])'([A-Z][^'\\\n]{2,})'""")
new=set()
def sub(line):
    out=[];pos=0
    def f(m):
        s=m.group(1)
        if s in EXC or 't(' == line[max(0,m.start()-2):m.start()]: return m.group(0)
        pre=line[:m.start()].rstrip()
        if pre.endswith(('===','!==','==','!=','case','from','import','t(')) : return m.group(0)
        if re.search(r'(className|classList|class)',pre[-40:]) and not '?' in pre[-12:]: pass
        if not re.search(r'[a-z ]',s) and len(s)<3: return m.group(0)
        if re.search(r'[:;]\s*[a-z-]+$',s) or 'px' in s or s.startswith(('Mon','Tue')) and False: return m.group(0)
        new.add(s); return "t('"+s+"')"
    return LIT.sub(f,line)
for f in files:
    L=open(f).read().split('\n'); ch=False
    for i,l in enumerate(L):
        if l.lstrip().startswith(('import','//','*')) or 'className=' in l and "'" not in l.split('className=')[1][:3] and False: continue
        n=sub(l)
        if n!=l: L[i]=n; ch=True
    if ch:
        s='\n'.join(L)
        if "from '" and 'i18n/index.js' not in s:
            import os
            rel=os.path.relpath('src/i18n/index.js',os.path.dirname(f)); rel=rel if rel.startswith('.') else './'+rel
            lines=s.split('\n'); idx=max(i for i,l in enumerate(lines) if l.startswith('import '))
            j=idx
            while not lines[j].rstrip().endswith(';'): j+=1
            lines.insert(j+1,f"import {{ t }} from '{rel}';"); s='\n'.join(lines)
        open(f,'w').write(s)
open('/tmp/keys2.txt','w').write('\n'.join(sorted(new)))
print(len(new))
