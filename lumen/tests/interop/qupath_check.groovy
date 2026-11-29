import qupath.lib.io.PathIO
import qupath.lib.analysis.features.ObjectMeasurements
def objs = PathIO.readObjects(new File('/tmp/ij/pack/qupath_objets.geojson'))
println "OBJS " + objs.size()
addObjects(objs)
def dets = getDetectionObjects()
println "DETS " + dets.size() + " class " + dets[0].getPathClass()
def server = getCurrentServer()
def sb = new StringBuilder()
dets.each { d ->
  ObjectMeasurements.addIntensityMeasurements(server, d, 1.0, [ObjectMeasurements.Measurements.MEAN], [ObjectMeasurements.Compartments.CELL])
  def ml = d.getMeasurementList()
  def mean = ml.keySet().find { it.toLowerCase().contains('mean') && !it.contains('LUMEN') && !it.startsWith('Mean intensity') }
  sb.append(d.getName()).append(';').append(d.getROI().getArea()).append(';').append(mean ? ml.get(mean) : 'NA').append(';').append(ml.get('Area µm^2')).append('\n')
}
new File('/tmp/ij/qupath_meas.csv').text = sb.toString()
println "KEYS " + dets[0].getMeasurementList().keySet()
