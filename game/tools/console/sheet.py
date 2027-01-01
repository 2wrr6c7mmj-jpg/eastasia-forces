# コマを並べる：python3 sheet.py <コマの置き場> <出す先> <列の数> <コマ,コマ,…>
import sys,os; from PIL import Image
Z=float(os.environ.get('Z',1))
D,OUT,c=sys.argv[1],sys.argv[2],int(sys.argv[3]); I=[Image.open(f'{D}/{int(i):03d}.png').convert('RGB') for i in sys.argv[4].split(',')]; I=[m.resize((round(m.width*Z),round(m.height*Z)),Image.LANCZOS) for m in I]; w,g=I[0].size; W=Image.new('RGB',(c*(w+6),(len(I)+c-1)//c*(g+6)))
for i,m in enumerate(I): W.paste(m,(i%c*(w+6),i//c*(g+6)))
W.save(OUT)
