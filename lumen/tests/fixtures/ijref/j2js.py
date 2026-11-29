# Transpileur Java -> JavaScript minimal pour du code numérique d'ImageJ (domaine public).
# Sémantique entière : les variables locales déclarées int sont tronquées à chaque affectation.
import re, sys
PRIM = r'(?:int|double|float|boolean|long|short|byte|char)'
def split_methods(src, names=None):
    out = []; pat = re.compile(r'^[ \t]{1,4}(?:(?:public|private|protected|static|final|synchronized)\s+)*(?!else\b|return\b|new\b)([A-Za-z_][\w\[\]<>]*(?:\s*\[\s*\])*)\s+(?!if\b|for\b|while\b|switch\b|catch\b)(\w+)\s*\(([^)]*)\)\s*(?:throws [\w, ]+)?\s*\{', re.M)
    for m in pat.finditer(src):
        i = m.end(); depth = 1
        while depth:
            c = src[i]
            if c == '{': depth += 1
            elif c == '}': depth -= 1
            elif c == '"':
                i += 1
                while src[i] != '"': i += 2 if src[i] == '\\' else 1
            elif src.startswith('//', i): i = src.index('\n', i)
            elif src.startswith('/*', i): i = src.index('*/', i) + 1
            i += 1
        if names is None or m.group(2) in names: out.append((m.group(1), m.group(2), m.group(3), src[m.end():i - 1]))
    return out
def strip_comments(s):
    s = re.sub(r'/\*.*?\*/', '', s, flags=re.S); return re.sub(r'//[^\n]*', '', s)
def conv(ret, name, params, body, prefix='', intfields=()):
    body = strip_comments(body); ints = set(intfields)
    pnames = []
    for p in [x.strip() for x in params.split(',') if x.strip()]:
        p = re.sub(r'\bfinal\s+', '', p); toks = p.replace('[', ' [').split(); pn = toks[-1].replace('[]', '').strip('[] ')
        pnames.append(pn)
        if re.match(r'(int|long|short|byte)\b', p) and '[' not in p: ints.add(pn)
    # tableaux
    body = re.sub(r'new\s+(double)\s*\[([^\]]+)\]', r'new Float64Array(\2)', body)
    body = re.sub(r'new\s+(float)\s*\[([^\]]+)\]', r'new Float32Array(\2)', body)
    body = re.sub(r'new\s+(int)\s*\[([^\]]+)\]', r'new Int32Array(\2)', body)
    body = re.sub(r'new\s+(short)\s*\[([^\]]+)\]', r'new Int16Array(\2)', body)
    body = re.sub(r'new\s+(byte)\s*\[([^\]]+)\]', r'new Int8Array(\2)', body)
    body = re.sub(r'new\s+(boolean)\s*\[([^\]]+)\]', r'new Uint8Array(\2)', body)
    body = re.sub(r'new\s+long\s*\[([^\]]+)\]', r'new Float64Array(\1)', body)
    # déclarations
    def decl(m):
        typ, arr, rest = m.group(2), m.group(3), m.group(4)
        isarr = bool(arr and '[' in arr); parts = []; depth = 0; cur = ''
        for ch in rest:
            if ch in '([{': depth += 1
            if ch in ')]}': depth -= 1
            if ch == ',' and depth == 0: parts.append(cur); cur = ''
            else: cur += ch
        parts.append(cur); res = []
        for p in parts:
            p = p.strip(); 
            if '=' in p:
                n, v = p.split('=', 1); n = n.strip(); arrn = '[' in n; n = n.replace('[]', '').replace('[', '').replace(']', '').strip()
                if typ in ('int', 'long', 'short', 'byte') and not isarr and not arrn: ints.add(n); v = 'Math.trunc(' + v.strip() + ')'
                res.append(n + ' = ' + v.strip())
            else:
                arrn = '[' in p; n = p.replace('[]', '').replace('[', '').replace(']', '').strip()
                if typ in ('int', 'long', 'short', 'byte') and not isarr and not arrn: ints.add(n)
                res.append(n + (' = null' if (isarr or arrn) else (' = false' if typ == 'boolean' else ' = 0')))
        return m.group(1) + 'let ' + ', '.join(res) + ';'
    body = re.sub(r'(^|[;{}\(]\s*|\n\s*)(?:final\s+)?(' + PRIM + r')\s*((?:\[\s*\]\s*)*)\s*([A-Za-z_][^;]*?);', lambda m: decl(m) if not m.group(1).rstrip().endswith('(') else m.group(0), body)
    # for (int i = ...
    def fordecl(m):
        ints.update(re.findall(r'(\w+)\s*=', m.group(2))) if m.group(1) in ('int', 'long') else None
        return 'for (let ' + m.group(2) + ';'
    body = re.sub(r'for\s*\(\s*(' + PRIM + r')\s+([^;]*);', fordecl, body)
    # casts
    body = re.sub(r'\(\s*(?:double|float)\s*\)', '', body)
    def casts(t):
        out = ''; i = 0; pat = re.compile(r'\(\s*(?:int|long)\s*\)\s*')
        while True:
            m = pat.search(t, i)
            if not m: out += t[i:]; break
            out += t[i:m.start()]; j = m.end(); k = j
            if k < len(t) and t[k] in '-+': k += 1
            while k < len(t) and (t[k].isalnum() or t[k] in '_.'): k += 1
            while k < len(t) and t[k] in '([':
                op = t[k]; cl = ')' if op == '(' else ']'; d = 0
                while True:
                    if t[k] == op: d += 1
                    elif t[k] == cl:
                        d -= 1
                        if d == 0: k += 1; break
                    k += 1
                if op == '(' : 
                    while k < len(t) and t[k] == '[': pass_ = 1; break
            out += 'Math.trunc(' + casts(t[j:k]) + ')'; i = k
        return out
    body = casts(body)
    body = re.sub(r'\(\s*(?:byte|short|char)\s*\)', '', body)
    body = body.replace('Double.MAX_VALUE', 'Number.MAX_VALUE').replace('Double.MIN_VALUE', '4.9e-324').replace('Integer.MAX_VALUE', '2147483647').replace('Integer.MIN_VALUE', '(-2147483648)').replace('Float.MAX_VALUE', '3.4028234663852886e38').replace('Double.NaN', 'NaN').replace('Float.NaN', 'NaN')
    body = re.sub(r'Double\.isNaN', 'isNaN', body); body = re.sub(r'Float\.isNaN', 'isNaN', body)
    body = re.sub(r'(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)[fFdDL]\b', r'\1', body); body = re.sub(r'(\.\d+)[fFdD]\b', r'\1', body)
    body = re.sub(r'IJ\.log\s*\([^;]*\);', '', body); body = re.sub(r'IJ\.(?:showStatus|showProgress|error)\([^;]*\);', '', body)
    # affectations entières : troncature
    body = re.sub(r'System\.arraycopy\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)', r'\3.set(\1.subarray(\2, (\2) + (\5)), \4)', body)
    keep = []
    def prot(m): keep.append(m.group(0)); return '\x00%d\x00' % (len(keep) - 1)
    body = re.sub(r'\blet [^;]*;', prot, body)
    if ints:
        alt = '|'.join(sorted(map(re.escape, ints), key=len, reverse=True))
        body = re.sub(r'(?<![\w\.\]])(' + alt + r')\s*=(?!=)\s*([^;]+?);', lambda m: m.group(1) + ' = Math.trunc(' + m.group(2) + ');' if not m.group(2).startswith('Math.trunc(') or True else m.group(0), body)
        body = re.sub(r'(?<![\w\.\]])(' + alt + r')\s*/=\s*([^;]+?);', r'\1 = Math.trunc(\1 / (\2));', body)
        body = re.sub(r'(?<![\w\.\]])(' + alt + r')\s*\*=\s*([^;]+?);', r'\1 = Math.trunc(\1 * (\2));', body)
    body = re.sub(r'\x00(\d+)\x00', lambda m: keep[int(m.group(1))], body)
    if ret in ('int', 'long'): body = re.sub(r'\breturn\s+([^;]+);', r'return Math.trunc(\1);', body)
    return prefix + name + ' = function (' + ', '.join(pnames) + ') {' + body + '};\n', ints
if __name__ == '__main__':
    src = open(sys.argv[1]).read(); names = sys.argv[3].split(',') if len(sys.argv) > 3 else None
    for r, n, p, b in split_methods(src, names): sys.stdout.write(conv(r, n, p, b, sys.argv[2])[0])
