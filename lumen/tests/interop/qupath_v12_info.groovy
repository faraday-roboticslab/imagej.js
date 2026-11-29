def server = getCurrentServer()
println "SERVER " + server.getWidth() + "x" + server.getHeight() + " C" + server.nChannels() + " " + server.getPixelType() + " px " + server.getPixelCalibration().getPixelWidthMicrons() + " canaux " + server.getMetadata().getChannels().collect { it.getName() }
