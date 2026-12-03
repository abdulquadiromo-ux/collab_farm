from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import re
import xml.etree.ElementTree as ET

BASE = Path(__file__).parent
SOURCE = BASE / 'COLLABFARM_AS_BUILT_PRD.md'
OUTPUT = BASE / 'COLLABFARM_AS_BUILT_PRD.docx'

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PKG = 'http://schemas.openxmlformats.org/package/2006/relationships'
CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
ET.register_namespace('w', W)
ET.register_namespace('r', R)

def q(local):
    return f'{{{W}}}{local}'

def add_text(parent, text, bold=False, size=None, italic=False):
    run = ET.SubElement(parent, q('r'))
    props = ET.SubElement(run, q('rPr'))
    fonts = ET.SubElement(props, q('rFonts'))
    for attr in ('ascii', 'hAnsi', 'cs', 'eastAsia'):
        fonts.set(q(attr), 'Times New Roman')
    if bold:
        ET.SubElement(props, q('b'))
    if italic:
        ET.SubElement(props, q('i'))
    if size:
        ET.SubElement(props, q('sz')).set(q('val'), str(size))
        ET.SubElement(props, q('szCs')).set(q('val'), str(size))
    t = ET.SubElement(run, q('t'))
    if text.startswith(' ') or text.endswith(' ') or '  ' in text:
        t.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
    t.text = text
    return run

def add_para(parent, text='', style='Normal', bold_prefix=False, num_id=None):
    p = ET.SubElement(parent, q('p'))
    ppr = ET.SubElement(p, q('pPr'))
    ET.SubElement(ppr, q('pStyle')).set(q('val'), style)
    if style.startswith('Heading') or style == 'Title':
        ET.SubElement(ppr, q('keepNext'))
    if num_id is not None:
        npr = ET.SubElement(ppr, q('numPr'))
        ET.SubElement(npr, q('ilvl')).set(q('val'), '0')
        ET.SubElement(npr, q('numId')).set(q('val'), str(num_id))
    parts = re.split(r'(\*\*.*?\*\*)', text)
    for part in parts:
        if not part:
            continue
        is_bold = part.startswith('**') and part.endswith('**')
        add_text(p, part[2:-2] if is_bold else part, bold=is_bold)
    return p

def shade(cell, fill):
    tcpr = cell.find(q('tcPr'))
    if tcpr is None:
        tcpr = ET.SubElement(cell, q('tcPr'))
    shd = ET.SubElement(tcpr, q('shd'))
    shd.set(q('fill'), fill)
    shd.set(q('val'), 'clear')

def add_table(body, rows):
    count = max((len(row) for row in rows), default=1)
    width = 9360
    each = width // count
    table = ET.SubElement(body, q('tbl'))
    tblpr = ET.SubElement(table, q('tblPr'))
    tblw = ET.SubElement(tblpr, q('tblW'))
    tblw.set(q('w'), str(width)); tblw.set(q('type'), 'dxa')
    layout = ET.SubElement(tblpr, q('tblLayout')); layout.set(q('type'), 'fixed')
    borders = ET.SubElement(tblpr, q('tblBorders'))
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        item = ET.SubElement(borders, q(edge))
        item.set(q('val'), 'single'); item.set(q('sz'), '4'); item.set(q('space'), '0'); item.set(q('color'), 'D9D9D9')
    grid = ET.SubElement(table, q('tblGrid'))
    for _ in range(count):
        ET.SubElement(grid, q('gridCol')).set(q('w'), str(each))
    for ri, row in enumerate(rows):
        tr = ET.SubElement(table, q('tr'))
        if ri == 0:
            trpr = ET.SubElement(tr, q('trPr'))
            ET.SubElement(trpr, q('tblHeader'))
        for ci in range(count):
            cell = ET.SubElement(tr, q('tc'))
            tcpr = ET.SubElement(cell, q('tcPr'))
            tcw = ET.SubElement(tcpr, q('tcW')); tcw.set(q('w'), str(each)); tcw.set(q('type'), 'dxa')
            ET.SubElement(tcpr, q('vAlign')).set(q('val'), 'top')
            margins = ET.SubElement(tcpr, q('tcMar'))
            for edge in ('top', 'start', 'bottom', 'end'):
                m = ET.SubElement(margins, q(edge)); m.set(q('w'), '90'); m.set(q('type'), 'dxa')
            if ri == 0:
                shade(cell, 'E7EDF5')
            p = ET.SubElement(cell, q('p'))
            pp = ET.SubElement(p, q('pPr')); ET.SubElement(pp, q('pStyle')).set(q('val'), 'Normal')
            val = row[ci] if ci < len(row) else ''
            for part in re.split(r'(\*\*.*?\*\*)', val):
                if part:
                    is_bold = part.startswith('**') and part.endswith('**')
                    add_text(p, part[2:-2] if is_bold else part, bold=(ri == 0 or is_bold), size=20)
    ET.SubElement(body, q('p'))

def parse_table(lines, start):
    rows = []
    i = start
    while i < len(lines) and lines[i].strip().startswith('|'):
        cells = [x.strip() for x in lines[i].strip().strip('|').split('|')]
        if not all(re.fullmatch(r':?-{3,}:?', x or '-') for x in cells):
            rows.append(cells)
        i += 1
    return rows, i

def build_document():
    lines = SOURCE.read_text(encoding='utf-8').splitlines()
    doc = ET.Element(q('document'))
    body = ET.SubElement(doc, q('body'))
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1; continue
        if line.startswith('|'):
            rows, i = parse_table(lines, i)
            if rows: add_table(body, rows)
            continue
        if line.startswith('# '):
            add_para(body, line[2:], 'Title'); i += 1; continue
        if line.startswith('## '):
            add_para(body, line[3:], 'Subtitle'); i += 1; continue
        if line.startswith('### '):
            add_para(body, line[4:], 'Heading1'); i += 1; continue
        if line.startswith('#### '):
            add_para(body, line[5:], 'Heading2'); i += 1; continue
        if line.startswith('- '):
            add_para(body, line[2:], 'Normal', num_id=1); i += 1; continue
        m = re.match(r'^(\d+)\.\s+(.*)', line)
        if m:
            add_para(body, m.group(2), 'Normal', num_id=2); i += 1; continue
        if line == '---':
            i += 1; continue
        add_para(body, line, 'Normal'); i += 1
    sect = ET.SubElement(body, q('sectPr'))
    pg = ET.SubElement(sect, q('pgSz')); pg.set(q('w'), '12240'); pg.set(q('h'), '15840')
    mar = ET.SubElement(sect, q('pgMar'))
    for key, value in (('top','1440'),('right','1440'),('bottom','1440'),('left','1440'),('header','720'),('footer','720'),('gutter','0')):
        mar.set(q(key), value)
    return ET.tostring(doc, encoding='utf-8', xml_declaration=True)

def styles_xml():
    root = ET.Element(q('styles'))
    defs = [
        ('Normal', 'Normal', 24, False, '000000'),
        ('Title', 'Title', 38, True, '000000'),
        ('Subtitle', 'Subtitle', 26, False, '404040'),
        ('Heading1', 'Heading 1', 30, True, '000000'),
        ('Heading2', 'Heading 2', 26, True, '000000'),
    ]
    for sid, name, size, bold, color in defs:
        style = ET.SubElement(root, q('style')); style.set(q('type'), 'paragraph'); style.set(q('styleId'), sid)
        ET.SubElement(style, q('name')).set(q('val'), name)
        if sid == 'Normal': ET.SubElement(style, q('qFormat'))
        ppr = ET.SubElement(style, q('pPr'))
        spacing = ET.SubElement(ppr, q('spacing'))
        spacing.set(q('after'), '120' if sid == 'Normal' else ('240' if sid in ('Title','Heading1') else '120'))
        spacing.set(q('line'), '264'); spacing.set(q('lineRule'), 'auto')
        if sid.startswith('Heading') or sid == 'Title': ET.SubElement(ppr, q('keepNext'))
        rpr = ET.SubElement(style, q('rPr'))
        fonts = ET.SubElement(rpr, q('rFonts'))
        for attr in ('ascii','hAnsi','cs','eastAsia'): fonts.set(q(attr), 'Times New Roman')
        ET.SubElement(rpr, q('sz')).set(q('val'), str(size)); ET.SubElement(rpr, q('szCs')).set(q('val'), str(size))
        ET.SubElement(rpr, q('color')).set(q('val'), color)
        if bold: ET.SubElement(rpr, q('b'))
    return ET.tostring(root, encoding='utf-8', xml_declaration=True)

def numbering_xml():
    root = ET.Element(q('numbering'))
    for aid, fmt, text in ((0,'bullet','•'), (1,'decimal','%1.')):
        abstract = ET.SubElement(root, q('abstractNum')); abstract.set(q('abstractNumId'), str(aid))
        lvl = ET.SubElement(abstract, q('lvl')); lvl.set(q('ilvl'), '0')
        ET.SubElement(lvl, q('start')).set(q('val'), '1')
        ET.SubElement(lvl, q('numFmt')).set(q('val'), fmt)
        ET.SubElement(lvl, q('lvlText')).set(q('val'), text)
        ET.SubElement(lvl, q('lvlJc')).set(q('val'), 'left')
        ppr = ET.SubElement(lvl, q('pPr'))
        tabs = ET.SubElement(ppr, q('tabs')); tab = ET.SubElement(tabs, q('tab')); tab.set(q('val'), 'num'); tab.set(q('pos'), '720')
        ind = ET.SubElement(ppr, q('ind')); ind.set(q('left'), '720'); ind.set(q('hanging'), '360')
    for aid in (0, 1):
        num = ET.SubElement(root, q('num')); num.set(q('numId'), str(aid+1))
        ET.SubElement(num, q('abstractNumId')).set(q('val'), str(aid))
    return ET.tostring(root, encoding='utf-8', xml_declaration=True)

def main():
    content_types = ET.Element(f'{{{CT}}}Types')
    ET.SubElement(content_types, f'{{{CT}}}Default', {'Extension':'rels','ContentType':'application/vnd.openxmlformats-package.relationships+xml'})
    ET.SubElement(content_types, f'{{{CT}}}Default', {'Extension':'xml','ContentType':'application/xml'})
    ET.SubElement(content_types, f'{{{CT}}}Override', {'PartName':'/word/document.xml','ContentType':'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'})
    ET.SubElement(content_types, f'{{{CT}}}Override', {'PartName':'/word/styles.xml','ContentType':'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml'})
    ET.SubElement(content_types, f'{{{CT}}}Override', {'PartName':'/word/numbering.xml','ContentType':'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml'})
    rels = ET.Element(f'{{{PKG}}}Relationships')
    ET.SubElement(rels, f'{{{PKG}}}Relationship', {'Id':'rId1','Type':'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument','Target':'word/document.xml'})
    docrels = ET.Element(f'{{{PKG}}}Relationships')
    ET.SubElement(docrels, f'{{{PKG}}}Relationship', {'Id':'rIdStyles','Type':'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles','Target':'styles.xml'})
    ET.SubElement(docrels, f'{{{PKG}}}Relationship', {'Id':'rIdNumbering','Type':'http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering','Target':'numbering.xml'})
    with ZipFile(OUTPUT, 'w', ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', ET.tostring(content_types, encoding='utf-8', xml_declaration=True))
        z.writestr('_rels/.rels', ET.tostring(rels, encoding='utf-8', xml_declaration=True))
        z.writestr('word/document.xml', build_document())
        z.writestr('word/_rels/document.xml.rels', ET.tostring(docrels, encoding='utf-8', xml_declaration=True))
        z.writestr('word/styles.xml', styles_xml())
        z.writestr('word/numbering.xml', numbering_xml())
    print(OUTPUT)

if __name__ == '__main__': main()
