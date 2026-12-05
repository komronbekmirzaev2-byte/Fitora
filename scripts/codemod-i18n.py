import re,sys,glob,os
files=[f for f in glob.glob('src/**/*.jsx',recursive=True)]
skip=('src/main.jsx',)
ATTR=re.compile(r'''\b(aria-label|title|placeholder|alt)="([^"{}]*[A-Za-z][^"{}]*)"''')
TEXT=re.compile(r'''(?<![=\-])>(\s*)([A-Za-z0-9“"'‘][A-Za-z0-9 ,.!?:;'’“”"·—–()+%/…&×→-]*?)(\s*)<(?![=])''')
keys=set()
def q(s): return s.replace('\\','\\\\').replace("'","\\'")
def attr(m):
    keys.add(m.group(2)); return f"{m.group(1)}={{t('{q(m.group(2))}')}}"
def text(m):
    s=m.group(2)
    if not re.search(r'[A-Za-z]{2}',s) or '&&' in s: return m.group(0)
    if s.strip()!=s: return m.group(0)
    keys.add(s)
    return f">{m.group(1)}{{t('{q(s)}')}}{m.group(3)}<"
for f in files:
    if f in skip: continue
    src=open(f).read(); o=src
    src=ATTR.sub(attr,src)
    src=TEXT.sub(text,src)
    if src!=o:
        rel=os.path.relpath('src/i18n/index.js',os.path.dirname(f))
        if not rel.startswith('.'): rel='./'+rel
        if "from '"+rel+"'" not in src and 'i18n/index.js' not in src:
            # insert import after the last import line
            lines=src.split('\n'); idx=max(i for i,l in enumerate(lines) if l.startswith('import '))
            # handle multi-line import end
            j=idx
            while not lines[j].rstrip().endswith(';'): j+=1
            lines.insert(j+1,f"import {{ t }} from '{rel}';")
            src='\n'.join(lines)
        open(f,'w').write(src)
        print(f, 'changed')
open('/tmp/keys.txt','w').write('\n'.join(sorted(keys)))
print(len(keys),'keys')
