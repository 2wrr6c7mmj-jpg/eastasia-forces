# 置き場。絵・立体・描き出したコマは、このフォルダの中に作る（git には入れない）。素材は src/ に置くか、CONSOLE_SRC で場所を指す
import os
CIC = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('CONSOLE_SRC', CIC + '/src')
EA = os.environ.get('CONSOLE_EA', CIC + '/../../src/m/ea.json')  # 海岸線（ゲームの地図）
