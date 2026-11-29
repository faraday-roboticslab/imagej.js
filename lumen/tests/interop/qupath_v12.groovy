// LUMEN v1.2 : OME-TIFF, objets classés et régions nommées relus par un vrai QuPath
import qupath.lib.io.PathIO
def server = getCurrentServer()
println "SERVER " + server.getWidth() + "x" + server.getHeight() + " C" + server.nChannels() + " px " + server.getPixelCalibration().getPixelWidthMicrons()
def objs = PathIO.readObjects(new File('/tmp/lumen_objets.geojson'))
def regs = PathIO.readObjects(new File('/tmp/lumen_regions.geojson'))
addObjects(objs); addObjects(regs)
println "DETS " + getDetectionObjects().size() + " " + getDetectionObjects().countBy { String.valueOf(it.getPathClass()) }
getAnnotationObjects().each { println "ANN " + it.getName() + " | " + it.getPathClass() + " | " + it.getROI().getArea() }
resolveHierarchy()
getAnnotationObjects().each { println "HIER " + it.getName() + " parent=" + it.getParent()?.getName() + " detections=" + it.getChildObjects().findAll { c -> c.isDetection() }.size() + " descendants=" + it.nDescendants() }
