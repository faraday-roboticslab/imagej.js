#!/bin/sh
# Données réelles publiques utilisées par les tests (jamais intégrées à l'application).
set -e
mkdir -p /tmp/gh && cd /tmp/gh
for r in nimne/readlif AllenCellModeling/aicspylibczi soft-matter/pims_nd2 openslide/openslide-python masih4/BitDepth_NucSeg weigertlab/trackastra; do
  d=$(echo $r | tr / _); [ -d $d ] || GIT_LFS_SKIP_SMUDGE=1 git clone -q --depth 1 https://github.com/$r $d
done
mkdir -p /tmp/bd && cd /tmp/bd && unzip -q -o /tmp/gh/masih4_BitDepth_NucSeg/data/data.zip

# v1.0 : fichiers réels pour formats2.js (dans /tmp/fmt), lus ensuite par fixtures/make_format2_refs.py
mkdir -p /tmp/fmt
B=https://raw.githubusercontent.com
for f in 08_carbon.dm3 "dmTest_3D_int16_64,65,66.dm3" "dmTest_3D_int16_64,65,66.dm4" dmTest_float32_nonSquare_diffPixelSize.dm3 dmTest_float32_nonSquare_diffPixelSize.dm4 temp.mrc; do curl -sL "$B/ercius/openNCEM/master/ncempy/data/$f" -o "/tmp/fmt/$f"; done
for f in movie.stk multi.fits simple.fits test_000_.SPE test_v0501_000_.SPE chelsea.npy; do curl -sL "$B/imageio/test_images/main/$f" -o "/tmp/fmt/$f"; done
python3 - <<'PY'
import shutil, os
from pydicom.data import get_testdata_file
for f in ['CT_small.dcm','MR_small.dcm','MR_small_bigendian.dcm','SC_rgb_small_odd.dcm']: shutil.copy(get_testdata_file(f), '/tmp/fmt/'+f)
import nibabel.testing as nt
d=os.path.dirname(nt.__file__)+'/../tests/data/'
for f in ['anatomical.nii','example4d.nii.gz']: shutil.copy(d+f,'/tmp/fmt/'+f)
PY
