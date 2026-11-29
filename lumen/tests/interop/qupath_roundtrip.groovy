import qupath.lib.io.PathIO
import qupath.lib.objects.PathObjects
import qupath.lib.roi.ROIs
import qupath.lib.regions.ImagePlane
def objs = PathIO.readObjects(new File('/tmp/ij/pack/qupath_objets.geojson'))
addObjects(objs)
def plane = ImagePlane.getDefaultPlane()
def e = PathObjects.createAnnotationObject(ROIs.createEllipseROI(50, 60, 40, 30, plane), getPathClass('Tumor')); e.setName('ellipse QuPath')
def r = PathObjects.createAnnotationObject(ROIs.createRectangleROI(200, 100, 50, 80, plane), getPathClass('Stroma')); r.setName('rectangle QuPath')
def p = PathObjects.createAnnotationObject(ROIs.createPolygonROI([10d, 60d, 80d, 20d] as double[], [250d, 240d, 300d, 310d] as double[], plane)); p.setName('polygone QuPath')
addObjects([e, r, p])
exportObjectsToGeoJson(getDetectionObjects(), '/tmp/ij/qp_detections.geojson', 'FEATURE_COLLECTION')
exportObjectsToGeoJson(getAnnotationObjects(), '/tmp/ij/qp_annotations.geojson', 'FEATURE_COLLECTION')
def sb = new StringBuilder()
(getAnnotationObjects() + getDetectionObjects()).each { sb.append(it.getName()).append(';').append(it.getROI().getArea()).append('\n') }
new File('/tmp/ij/qp_areas.csv').text = sb.toString()
println "EXPORT " + getDetectionObjects().size() + " detections, " + getAnnotationObjects().size() + " annotations"
