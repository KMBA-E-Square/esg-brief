import sys,unittest,tempfile,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import collect
class ArchiveTest(unittest.TestCase):
 def test_write_multiple_months_and_restore(self):
  with tempfile.TemporaryDirectory() as tmp:
   old=collect.ARCHIVE
   try:
    collect.ARCHIVE=Path(tmp)
    data={str(i):{'id':str(i),'date':'2026-11-01' if i%2 else '2026-12-05','kind':'news','title':f'item {i}'} for i in range(800)}
    collect.write_archive(data)
    self.assertEqual(len(list(Path(tmp).glob('*.json'))),2)
    self.assertEqual(sum(len(json.loads(p.read_text())['articles']) for p in Path(tmp).glob('*.json')),800)
    self.assertEqual(len(collect.load_archive()),800)
   finally:collect.ARCHIVE=old
if __name__=='__main__':unittest.main()
