/* ---------------- seuillages automatiques d'ImageJ (AutoThresholder.java, domaine public), traduits ligne à ligne ---------------- */
(function (root) {
'use strict';
var T = { subOne: true };
T.METHODS = ['Default', 'Huang', 'Intermodes', 'IsoData', 'IJ_IsoData', 'Li', 'MaxEntropy', 'Mean', 'MinError', 'Minimum', 'Moments', 'Otsu', 'Percentile', 'RenyiEntropy', 'Shanbhag', 'Triangle', 'Yen'];
T.bilevel = function (data) { /* image à deux niveaux : seuil entre les deux */
  let first = -1, second = -1, n = 0;
  for (let i = 0; i < data.length; i++) { if (data[i] > 0) { n++; if (n > 2) return -1; if (first < 0) first = i; else second = i; } }
  return n === 1 ? first - (T.subOne ? 1 : 0) : n === 2 ? second - (T.subOne ? 1 : 0) : -1;
};
/* histogramme (256 classes ou plus) -> seuil, comme AutoThresholder.getThreshold */
T.getThreshold = function (method, histogram) {
  let threshold = T.bilevel(histogram); if (threshold >= 0) return threshold;
  let minbin = 0, maxbin = -1, h2 = histogram;
  if (histogram.length > 256) { minbin = -1; for (let i = 0; i < histogram.length; i++) if (histogram[i] > 0) maxbin = i; for (let i = histogram.length - 1; i >= 0; i--) if (histogram[i] > 0) minbin = i; h2 = new Int32Array(maxbin - minbin + 1); for (let i = minbin; i <= maxbin; i++) h2[i - minbin] = histogram[i]; }
  const f = { Default: T.defaultIsoData, IJ_IsoData: T.IJIsoData, MinError: T.MinErrorI }[method] || T[method]; if (!f) throw new Error('Méthode de seuillage inconnue : ' + method);
  threshold = f(h2 instanceof Int32Array ? h2 : Int32Array.from(h2)); if (threshold === -1) threshold = 0; return threshold + minbin;
};
T.defaultIsoData = function (data) {
		
		let n = Math.trunc(data.length);
		let data2 = new Int32Array(n);
		let mode = Math.trunc(0), maxCount = Math.trunc(0);
		for (let i=0; i<n; i++) {
			let count = Math.trunc(data[i]);
			data2[i] = data[i];
			if (data2[i]>maxCount) {
				maxCount = Math.trunc(data2[i]);
				mode = Math.trunc(i);
			}
		}
		let maxCount2 = Math.trunc(0);
		for (let i = 0; i<n; i++) {
			if ((data2[i]>maxCount2) && (i!=mode))
				maxCount2 = Math.trunc(data2[i]);
		}
		let hmax = Math.trunc(maxCount);
		if ((hmax>(maxCount2*2)) && (maxCount2!=0)) {
			hmax = Math.trunc(Math.trunc((maxCount2 * 1.5)));
			data2[mode] = hmax;
		}
		return Math.trunc(T.IJIsoData(data2));
	};
T.IJIsoData = function (data) {
		
		let level = 0;
		let maxValue = Math.trunc(data.length - 1);
		let result = 0, sum1 = 0, sum2 = 0, sum3 = 0, sum4 = 0;
		let count0 = Math.trunc(data[0]);
		data[0] = 0; 
		let countMax = Math.trunc(data[maxValue]);
		data[maxValue] = 0;
		let min = Math.trunc(0);
		while ((data[min]==0) && (min<maxValue))
			min++;
		let max = Math.trunc(maxValue);
		while ((data[max]==0) && (max>0))
			max--;
		if (min>=max) {
			data[0]= count0; data[maxValue]=countMax;
			level = Math.trunc(data.length/2);
			return Math.trunc(level);
		}
		let movingIndex = Math.trunc(min);
		let inc = Math.trunc(Math.max(max/40, 1));
		do {
			sum1=sum2=sum3=sum4=0.0;
			for (let i=min; i<=movingIndex; i++) {
				sum1 += i*data[i];
				sum2 += data[i];
			}
			for (let i=(movingIndex+1); i<=max; i++) {
				sum3 += i*data[i];
				sum4 += data[i];
			}			
			result = (sum1/sum2 + sum3/sum4)/2.0;
			movingIndex++;
		} while ((movingIndex+1)<=result && movingIndex<max-1);
		data[0]= count0; data[maxValue]=countMax;
		level = Math.trunc(Math.trunc(Math.round(result)));
		return Math.trunc(level);
	};
T.IJDefault = function (data) {
		
		let level = 0;
		let maxValue = Math.trunc(data.length - 1);
		let result = 0, sum1 = 0, sum2 = 0, sum3 = 0, sum4 = 0;
		
		let min = Math.trunc(0);
		while ((data[min]==0) && (min<maxValue))
			min++;
		let max = Math.trunc(maxValue);
		while ((data[max]==0) && (max>0))
			max--;
		if (min>=max) {
			level = Math.trunc(data.length/2);
			return Math.trunc(level);
		}
		
		let movingIndex = Math.trunc(min);
		let inc = Math.trunc(Math.max(max/40, 1));
		do {
			sum1=sum2=sum3=sum4=0.0;
			for (let i=min; i<=movingIndex; i++) {
				sum1 += i*data[i];
				sum2 += data[i];
			}
			for (let i=(movingIndex+1); i<=max; i++) {
				sum3 += i*data[i];
				sum4 += data[i];
			}			
			result = (sum1/sum2 + sum3/sum4)/2.0;
			movingIndex++;
		} while ((movingIndex+1)<=result && movingIndex<max-1);
		
		
		level = Math.trunc(Math.trunc(Math.round(result)));
		return Math.trunc(level);
	};
T.Huang = function (data) {
 		
 		
 		
 		
		
		
		let threshold = Math.trunc(-1);
		let ih = 0, it = 0;
		let first_bin = 0;
		let last_bin = 0;
		let sum_pix = 0;
		let num_pix = 0;
		let term = 0;
		let ent = 0;  
		let min_ent = 0; 
		let mu_x = 0;

		
		first_bin = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ ) {
			if ( data[ih] != 0 ) {
				first_bin = Math.trunc(ih);
				break;
			}
		}

		
		last_bin = Math.trunc(data.length - 1);
		for (ih = Math.trunc(data.length - 1); ih >= first_bin; ih-- ) {
			if ( data[ih] != 0 ) {
				last_bin = Math.trunc(ih);
				break;
 			}
 		}
		term = 1.0 /  ( last_bin - first_bin );
		let mu_0 = new Float64Array(data.length);
		sum_pix = Math.trunc(num_pix = 0);
		for ( ih = Math.trunc(first_bin); ih < data.length; ih++ ){
			sum_pix += ih * data[ih];
			num_pix += data[ih];
			
			mu_0[ih] = sum_pix /  num_pix;
		}
 
		let mu_1 = new Float64Array(data.length);
		sum_pix = Math.trunc(num_pix = 0);
		for ( ih = Math.trunc(last_bin); ih > 0; ih-- ){
			sum_pix += ih * data[ih];
			num_pix += data[ih];
			
			mu_1[ih - 1] = sum_pix /  num_pix;
		}

		
		threshold = Math.trunc(-1);
		min_ent = Number.MAX_VALUE;
		for ( it = Math.trunc(0); it < data.length; it++ ){
			ent = 0.0;
			for ( ih = Math.trunc(0); ih <= it; ih++ ) {
				
				mu_x = 1.0 / ( 1.0 + term * Math.abs ( ih - mu_0[it] ) );
				if ( !((mu_x  < 1e-06 ) || ( mu_x > 0.999999))) {
					
					ent += data[ih] * ( -mu_x * Math.log ( mu_x ) - ( 1.0 - mu_x ) * Math.log ( 1.0 - mu_x ) );
				}
			}

			for ( ih = Math.trunc(it + 1); ih < data.length; ih++ ) {
				
				mu_x = 1.0 / ( 1.0 + term * Math.abs ( ih - mu_1[it] ) );
				if ( !((mu_x  < 1e-06 ) || ( mu_x > 0.999999))) {
					
					ent += data[ih] * ( -mu_x * Math.log ( mu_x ) - ( 1.0 - mu_x ) * Math.log ( 1.0 - mu_x ) );
				}
			}
			
			if ( ent < min_ent ) {
				min_ent = ent;
				threshold = Math.trunc(it);
			}
		}
		return Math.trunc(threshold);
	};
T.bimodalTest = function (y) {
		let len = Math.trunc(y.length);
		let b = false;
		let modes = Math.trunc(0);
 
		for (let k=1;k<len-1;k++){
			if (y[k-1] < y[k] && y[k+1] < y[k]) {
				modes++;
				if (modes>2)
					return false;
			}
		}
		if (modes == 2)
			b = true;
		return b;
	};
T.Intermodes = function (data) {
		
		
		
		
		
		
		
		
		
		
		
		
		
		let iHisto = new Float64Array(data.length);
		let iter = Math.trunc(0);
		let threshold = Math.trunc(-1);
		for (let i=0; i<data.length; i++)
			iHisto[i]= data[i];

		while (!T.bimodalTest(iHisto) ) {
			 
			let previous = 0, current = 0, next = iHisto[0];
			for (let i = 0; i < data.length - 1; i++) {
				previous = current;
				current = next;
				next = iHisto[i + 1];
				iHisto[i] = (previous + current + next) / 3;
			}
			iHisto[data.length - 1] = (current + next) / 3;
			iter++;
			if (iter>10000) {
				threshold = Math.trunc(-1);
				
				return Math.trunc(threshold);
			}
		}

		
		let tt = Math.trunc(0);
		for (let i=1; i<data.length - 1; i++) {
			if (iHisto[i-1] < iHisto[i] && iHisto[i+1] < iHisto[i]){
				tt += i;
				
			}
		}
		threshold = Math.trunc(Math.trunc(Math.floor(tt/2.0)));
		return Math.trunc(threshold);
	};
T.IsoData = function (data) {
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		

		
		
		
		
		
		
		
		let i = 0, l = 0, toth = 0, totl = 0, h = 0, g = Math.trunc(0);
		for (i = Math.trunc(1); i < data.length; i++){
			if (data[i] > 0){
				g = Math.trunc(i + 1);
				break;
			}
		}
		while (true){
			l = Math.trunc(0);
			totl = Math.trunc(0);
			for (i = Math.trunc(0); i < g; i++) {
				 totl = Math.trunc(totl + data[i]);
				 l = Math.trunc(l + (data[i] * i));
			}
			h = Math.trunc(0);
			toth = Math.trunc(0);
			for (i = Math.trunc(g + 1); i < data.length; i++){
				toth += data[i];
				h += (data[i]*i);
			}
			if (totl > 0 && toth > 0){
				l = Math.trunc(l / (totl));
				h = Math.trunc(h / (toth));
				if (g == Math.trunc(Math.round((l + h) / 2.0)))
					break;
			}
			g++;
			if (g >data.length-2){
				
				return Math.trunc(-1);
			}
		}
		return Math.trunc(g);
	};
T.Li = function (data) {
		
		
		
		
		
		
		
		
		
		
		
		let threshold = 0;
		let ih = 0;
		let num_pixels = 0;
		let sum_back = 0; 
		let sum_obj = 0;  
		let num_back = 0; 
		let num_obj = 0;  
		let old_thresh = 0;
		let new_thresh = 0;
		let mean_back = 0; 
		let mean_obj = 0;  
		let mean = 0;  
		let tolerance = 0; 
		let temp = 0;

		tolerance=0.5;
		num_pixels = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ )
			num_pixels += data[ih];

		
		mean = 0.0;
		for ( ih = Math.trunc(0); ih < data.length; ih++ ) 
			mean += ih * data[ih];
		mean /= num_pixels;
		
		new_thresh = mean;

		do{
			old_thresh = new_thresh;
			threshold = Math.trunc(Math.trunc((old_thresh + 0.5)));	
			
			
			sum_back = Math.trunc(0);
			num_back = Math.trunc(0);
			for ( ih = Math.trunc(0); ih <= threshold; ih++ ) {
				sum_back += ih * data[ih];
				num_back += data[ih];
			}
			mean_back = ( num_back == 0 ? 0.0 : ( sum_back /  num_back ) );
			
			sum_obj = Math.trunc(0);
			num_obj = Math.trunc(0);
			for ( ih = Math.trunc(threshold + 1); ih < data.length; ih++ ) {
				sum_obj += ih * data[ih];
				num_obj += data[ih];
			}
			mean_obj = ( num_obj == 0 ? 0.0 : ( sum_obj /  num_obj ) );

			
			
			
			
			
			
			
			
			temp = ( mean_back - mean_obj ) / ( Math.log ( mean_back ) - Math.log ( mean_obj ) );

			if (temp < -2.220446049250313E-16)
				new_thresh = Math.trunc((temp - 0.5));
			else
				new_thresh = Math.trunc((temp + 0.5));
			
		}
		while ( Math.abs ( new_thresh - old_thresh ) > tolerance );
		return Math.trunc(threshold);
	};
T.MaxEntropy = function (data) {
		
		
		
		
		
		
		
		let threshold = Math.trunc(-1);
		let ih = 0, it = 0;
		let first_bin = 0;
		let last_bin = 0;
		let tot_ent = 0;  
		let max_ent = 0;  
		let ent_back = 0; 
		let ent_obj = 0;  
		let norm_histo = new Float64Array(data.length); 
		let P1 = new Float64Array(data.length); 
		let P2 = new Float64Array(data.length);

		let total = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ )
			total+=data[ih];

		for (ih = Math.trunc(0); ih < data.length; ih++ )
			norm_histo[ih] = data[ih]/total;

		P1[0]=norm_histo[0];
		P2[0]=1.0-P1[0];
		for (ih = Math.trunc(1); ih < data.length; ih++ ){
			P1[ih]= P1[ih-1] + norm_histo[ih];
			P2[ih]= 1.0 - P1[ih];
		}

		
		first_bin = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ ) {
			if ( !(Math.abs(P1[ih])<2.220446049250313E-16)) {
				first_bin = Math.trunc(ih);
				break;
			}
		}

		
		last_bin = Math.trunc(data.length - 1);
		for (ih = Math.trunc(data.length - 1); ih >= first_bin; ih-- ) {
			if ( !(Math.abs(P2[ih])<2.220446049250313E-16)) {
				last_bin = Math.trunc(ih);
				break;
			}
		}

		
		
		max_ent = 4.9e-324;

		for ( it = Math.trunc(first_bin); it <= last_bin; it++ ) {
			
			ent_back = 0.0;
			for ( ih = Math.trunc(0); ih <= it; ih++ )  {
				if ( data[ih] !=0 ) {
					ent_back -= ( norm_histo[ih] / P1[it] ) * Math.log ( norm_histo[ih] / P1[it] );
				}
			}

			
			ent_obj = 0.0;
			for ( ih = Math.trunc(it + 1); ih < data.length; ih++ ){
				if (data[ih]!=0){
				ent_obj -= ( norm_histo[ih] / P2[it] ) * Math.log ( norm_histo[ih] / P2[it] );
				}
			}

			
			tot_ent = ent_back + ent_obj;

			
			if ( max_ent < tot_ent ) {
				max_ent = tot_ent;
				threshold = Math.trunc(it);
			}
		}
		return Math.trunc(threshold);
	};
T.Mean = function (data) {
		
		
		
		
		let threshold = Math.trunc(-1);
		let tot = Math.trunc(0), sum = Math.trunc(0);
		for (let i=0; i<data.length; i++){
			tot+= data[i];
			sum+=( Math.trunc(i)* Math.trunc(data[i]));
		}
		threshold = Math.trunc(Math.trunc(Math.floor(sum/tot)));
		return Math.trunc(threshold);
	};
T.MinErrorI = function (data) {
		  
		 
		
		
		
		

		let threshold = Math.trunc(T.Mean(data)); 
		let Tprev = Math.trunc(-2);
		let mu = 0, nu = 0, p = 0, q = 0, sigma2 = 0, tau2 = 0, w0 = 0, w1 = 0, w2 = 0, sqterm = 0, temp = 0;
		
		while (threshold!=Tprev){
			
			mu = T.B(data, threshold)/T.A(data, threshold);
			nu = (T.B(data, data.length - 1)-T.B(data, threshold))/(T.A(data, data.length - 1)-T.A(data, threshold));
			p = T.A(data, threshold)/T.A(data, data.length - 1);
			q = (T.A(data, data.length - 1)-T.A(data, threshold)) / T.A(data, data.length - 1);
			sigma2 = T.C(data, threshold)/T.A(data, threshold)-(mu*mu);
			tau2 = (T.C(data, data.length - 1)-T.C(data, threshold)) / (T.A(data, data.length - 1)-T.A(data, threshold)) - (nu*nu);

			
			w0 = 1.0/sigma2-1.0/tau2;
			w1 = mu/sigma2-nu/tau2;
			w2 = (mu*mu)/sigma2 - (nu*nu)/tau2 + Math.log10((sigma2*(q*q))/(tau2*(p*p)));

			
			sqterm = (w1*w1)-w0*w2;
			if (sqterm < 0) {
				
				return Math.trunc(threshold);
			}

			
			Tprev = Math.trunc(threshold);
			temp = (w1+Math.sqrt(sqterm))/w0;

			if ( isNaN(temp)) {
				
				threshold = Math.trunc(Tprev);
			}
			else
				threshold = Math.trunc(Math.trunc(Math.floor(temp)));
			
		}
		return Math.trunc(threshold);
	};
T.A = function (y, j) {
		let x = 0;
		for (let i=0;i<=j;i++)
			x+=y[i];
		return x;
	};
T.B = function (y, j) {
		let x = 0;
		for (let i=0;i<=j;i++)
			x+=i*y[i];
		return x;
	};
T.C = function (y, j) {
		let x = 0;
		for (let i=0;i<=j;i++)
			x+=i*i*y[i];
		return x;
	};
T.Minimum = function (data) {
		if (data.length < 2)
			return Math.trunc(0);
		
		
		
		
		
		
		
		
		
		
		
		
		let iter = Math.trunc(0);
		let threshold = Math.trunc(-1);
		let max = Math.trunc(-1);
		let iHisto = new Float64Array(data.length);

		for (let i=0; i<data.length; i++){
			iHisto[i]= data[i];
			if (data[i]>0) max = Math.trunc(i);
		}
		let tHisto = new Float64Array(iHisto.length); 
		while (!T.bimodalTest(iHisto) ) {
			 
			for (let i=1; i<data.length - 1; i++)
				tHisto[i]= (iHisto[i-1] + iHisto[i] +iHisto[i+1])/3;
			tHisto[0] = (iHisto[0]+iHisto[1])/3; 
			tHisto[data.length - 1] = (iHisto[data.length - 2]+iHisto[data.length - 1])/3; 
			iHisto.set(tHisto.subarray(0, (0) + (iHisto.length)), 0) ; 
			iter++;
			if (iter>10000) {
				threshold = Math.trunc(-1);
				
				return Math.trunc(threshold);
			}
		}
		
		
		for (let i=1; i<max; i++) {
			
			if (iHisto[i-1] > iHisto[i] && iHisto[i+1] >= iHisto[i]){
				threshold = Math.trunc(i);
				break;
			}
		}
		return Math.trunc(threshold);
	};
T.Moments = function (data) {
		
		
		
		
		
		
		
		let total = 0;
		let m0 = 1.0, m1 = 0.0, m2 = 0.0, m3 = 0.0, sum = 0.0, p0 = 0.0;
		let cd = 0, c0 = 0, c1 = 0, z0 = 0, z1 = 0;	
		let threshold = Math.trunc(-1);

		let histo = new Float64Array(data.length);

		for (let i=0; i<data.length; i++)
			total+=data[i];

		for (let i=0; i<data.length; i++)
			histo[i]=(data[i]/total); 

		
		for (let i = 0; i < data.length; i++ ){
			m1 += i * histo[i];
			m2 += i * i * histo[i];
			m3 += i * i * i * histo[i];
		}
		
		cd = m0 * m2 - m1 * m1;
		c0 = ( -m2 * m2 + m1 * m3 ) / cd;
		c1 = ( m0 * -m3 + m2 * m1 ) / cd;
		z0 = 0.5 * ( -c1 - Math.sqrt ( c1 * c1 - 4.0 * c0 ) );
		z1 = 0.5 * ( -c1 + Math.sqrt ( c1 * c1 - 4.0 * c0 ) );
		p0 = ( z1 - m1 ) / ( z1 - z0 );  

		
		
		sum=0;
		for (let i=0; i<data.length; i++){
			sum+=histo[i];
			if (sum>p0) {
				threshold = Math.trunc(i);
				break;
			}
		}
		return Math.trunc(threshold);
	};
T.Otsu = function (data) {
		
		
		
		
		let ih = 0;
		let threshold = Math.trunc(-1);
		let num_pixels = Math.trunc(0);
		let total_mean = 0;	
		let bcv = 0, term = 0;	
		let max_bcv = 0;		
		let cnh = new Float64Array(data.length);	
		let mean = new Float64Array(data.length); 
		let histo = new Float64Array(data.length);

		
		for ( ih = Math.trunc(0); ih < data.length; ih++ )
			num_pixels = Math.trunc(num_pixels+data[ih]);
	
		term = 1.0 /  num_pixels;

		
		for ( ih = Math.trunc(0); ih < data.length; ih++ ) {
			histo[ih] = term * data[ih];
		}

		
		cnh[0] = histo[0];
		for ( ih = Math.trunc(1); ih < data.length; ih++ ) {
			cnh[ih] = cnh[ih - 1] + histo[ih];
		}

		mean[0] = 0.0;

		for ( ih = Math.trunc(0 + 1); ih <data.length; ih++ ) {
			mean[ih] = mean[ih - 1] + ih * histo[ih];
		}

		total_mean = mean[data.length-1];

		
		threshold = Math.trunc((-2147483648));
		max_bcv = 0.0;

		for ( ih = Math.trunc(0); ih < data.length; ih++ ) {
			bcv = total_mean * cnh[ih] - mean[ih];
			bcv *= bcv / ( cnh[ih] * ( 1.0 - cnh[ih] ) );

			if ( max_bcv < bcv ) {
				max_bcv = bcv;
				threshold = Math.trunc(ih);
			}
		}
		return Math.trunc(threshold);
	};
T.Percentile = function (data) {
		
		
		
		
		
		

		let iter = Math.trunc(0);
		let threshold = Math.trunc(-1);
		let ptile = 0.5; 
		let avec = new Float64Array(data.length);

		for (let i=0; i<data.length; i++)
			avec[i]=0.0;

		let total = T.partialSum(data, data.length - 1);
		let temp = 1.0;
		for (let i=0; i<data.length; i++){
			avec[i]=Math.abs((T.partialSum(data, i)/total)-ptile);
			
			if (avec[i]<temp) {
				temp = avec[i];
				threshold = Math.trunc(i);
			}
		}
		return Math.trunc(threshold);
	};
T.partialSum = function (y, j) {
		let x = 0;
		for (let i=0;i<=j;i++)
			x+=y[i];
		return x;
	};
T.RenyiEntropy = function (data) {
		
		
		
		
		
		

		let threshold = 0; 
		let opt_threshold = 0;

		let ih = 0, it = 0;
		let first_bin = 0;
		let last_bin = 0;
		let tmp_var = 0;
		let t_star1 = 0, t_star2 = 0, t_star3 = 0;
		let beta1 = 0, beta2 = 0, beta3 = 0;
		let alpha = 0;
		let term = 0;
		let tot_ent = 0;  
		let max_ent = 0;  
		let ent_back = 0; 
		let ent_obj = 0;  
		let omega = 0;
		let norm_histo = new Float64Array(data.length); 
		let P1 = new Float64Array(data.length); 
		let P2 = new Float64Array(data.length);

		let total = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ )
			total+=data[ih];

		for (ih = Math.trunc(0); ih < data.length; ih++ )
			norm_histo[ih] = data[ih]/total;

		P1[0]=norm_histo[0];
		P2[0]=1.0-P1[0];
		for (ih = Math.trunc(1); ih < data.length; ih++ ){
			P1[ih]= P1[ih-1] + norm_histo[ih];
			P2[ih]= 1.0 - P1[ih];
		}

		
		first_bin = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ ) {
			if ( !(Math.abs(P1[ih])<2.220446049250313E-16)) {
				first_bin = Math.trunc(ih);
				break;
			}
		}

		
		last_bin = Math.trunc(data.length - 1);
		for (ih = Math.trunc(data.length - 1); ih >= first_bin; ih-- ) {
			if ( !(Math.abs(P2[ih])<2.220446049250313E-16)) {
				last_bin = Math.trunc(ih);
				break;
			}
		}

		
		
		
		threshold = Math.trunc(0); 
		max_ent = 0.0;

		for ( it = Math.trunc(first_bin); it <= last_bin; it++ ) {
			
			ent_back = 0.0;
			for ( ih = Math.trunc(0); ih <= it; ih++ )  {
				if ( data[ih] !=0 ) {
					ent_back -= ( norm_histo[ih] / P1[it] ) * Math.log ( norm_histo[ih] / P1[it] );
				}
			}

			
			ent_obj = 0.0;
			for ( ih = Math.trunc(it + 1); ih < data.length; ih++ ){
				if (data[ih]!=0){
				ent_obj -= ( norm_histo[ih] / P2[it] ) * Math.log ( norm_histo[ih] / P2[it] );
				}
			}

			
			tot_ent = ent_back + ent_obj;

			

			if ( max_ent < tot_ent ) {
				max_ent = tot_ent;
				threshold = Math.trunc(it);
			}
		}
		t_star2 = Math.trunc(threshold);

		
		threshold = Math.trunc(0); 
		max_ent = 0.0;
		alpha = 0.5;
		term = 1.0 / ( 1.0 - alpha );
		for ( it = Math.trunc(first_bin); it <= last_bin; it++ ) {
			
			ent_back = 0.0;
			for ( ih = Math.trunc(0); ih <= it; ih++ )
				ent_back += Math.sqrt ( norm_histo[ih] / P1[it] );

			
			ent_obj = 0.0;
			for ( ih = Math.trunc(it + 1); ih < data.length; ih++ )
				ent_obj += Math.sqrt ( norm_histo[ih] / P2[it] );

			
			tot_ent = term * ( ( ent_back * ent_obj ) > 0.0 ? Math.log ( ent_back * ent_obj ) : 0.0);

			if ( tot_ent > max_ent ){
				max_ent = tot_ent;
				threshold = Math.trunc(it);
			}
		}

		t_star1 = Math.trunc(threshold);

		threshold = Math.trunc(0); 
		max_ent = 0.0;
		alpha = 2.0;
		term = 1.0 / ( 1.0 - alpha );
		for ( it = Math.trunc(first_bin); it <= last_bin; it++ ) {
			
			ent_back = 0.0;
			for ( ih = Math.trunc(0); ih <= it; ih++ )
				ent_back += ( norm_histo[ih] * norm_histo[ih] ) / ( P1[it] * P1[it] );

			
			ent_obj = 0.0;
			for ( ih = Math.trunc(it + 1); ih < data.length; ih++ )
				ent_obj += ( norm_histo[ih] * norm_histo[ih] ) / ( P2[it] * P2[it] );

			
			tot_ent = term *( ( ent_back * ent_obj ) > 0.0 ? Math.log(ent_back * ent_obj ): 0.0 );

			if ( tot_ent > max_ent ){
				max_ent = tot_ent;
				threshold = Math.trunc(it);
			}
		}

		t_star3 = Math.trunc(threshold);

		
		if ( t_star2 < t_star1 ){
			tmp_var = Math.trunc(t_star1);
			t_star1 = Math.trunc(t_star2);
			t_star2 = Math.trunc(tmp_var);
		}
		if ( t_star3 < t_star2 ){
			tmp_var = Math.trunc(t_star2);
			t_star2 = Math.trunc(t_star3);
			t_star3 = Math.trunc(tmp_var);
		}
		if ( t_star2 < t_star1 ) {
			tmp_var = Math.trunc(t_star1);
			t_star1 = Math.trunc(t_star2);
			t_star2 = Math.trunc(tmp_var);
		}

		
		if ( Math.abs ( t_star1 - t_star2 ) <= 5 )  {
			if ( Math.abs ( t_star2 - t_star3 ) <= 5 ) {
				beta1 = Math.trunc(1);
				beta2 = Math.trunc(2);
				beta3 = Math.trunc(1);
			}
			else {
				beta1 = Math.trunc(0);
				beta2 = Math.trunc(1);
				beta3 = Math.trunc(3);
			}
		}
		else {
			if ( Math.abs ( t_star2 - t_star3 ) <= 5 ) {
				beta1 = Math.trunc(3);
				beta2 = Math.trunc(1);
				beta3 = Math.trunc(0);
			}
			else {
				beta1 = Math.trunc(1);
				beta2 = Math.trunc(2);
				beta3 = Math.trunc(1);
			}
		}
		
		
		omega = P1[t_star3] - P1[t_star1];
		opt_threshold = Math.trunc(Math.trunc((t_star1 * ( P1[t_star1] + 0.25 * omega * beta1 ) + 0.25 * t_star2 * omega * beta2  + t_star3 * ( P2[t_star3] + 0.25 * omega * beta3 ))));

		return Math.trunc(opt_threshold);
	};
T.Shanbhag = function (data) {
		
		
		
		let threshold = 0;
		let ih = 0, it = 0;
		let first_bin = 0;
		let last_bin = 0;
		let term = 0;
		let tot_ent = 0;  
		let min_ent = 0;  
		let ent_back = 0; 
		let ent_obj = 0;  
		let norm_histo = new Float64Array(data.length); 
		let P1 = new Float64Array(data.length); 
		let P2 = new Float64Array(data.length);

		let total = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ )
			total+=data[ih];

		for (ih = Math.trunc(0); ih < data.length; ih++ )
			norm_histo[ih] = data[ih]/total;

		P1[0]=norm_histo[0];
		P2[0]=1.0-P1[0];
		for (ih = Math.trunc(1); ih < data.length; ih++ ){
			P1[ih]= P1[ih-1] + norm_histo[ih];
			P2[ih]= 1.0 - P1[ih];
		}

		
		first_bin = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ ) {
			if ( !(Math.abs(P1[ih])<2.220446049250313E-16)) {
				first_bin = Math.trunc(ih);
				break;
			}
		}

		
		last_bin = Math.trunc(data.length - 1);
		for (ih = Math.trunc(data.length - 1); ih >= first_bin; ih-- ) {
			if ( !(Math.abs(P2[ih])<2.220446049250313E-16)) {
				last_bin = Math.trunc(ih);
				break;
			}
		}

		
		
		threshold = Math.trunc(-1);
		min_ent = Number.MAX_VALUE;

		for ( it = Math.trunc(first_bin); it <= last_bin; it++ ) {
			
			ent_back = 0.0;
			term = 0.5 / P1[it];
			for ( ih = Math.trunc(1); ih <= it; ih++ )  { 
				ent_back -= norm_histo[ih] * Math.log ( 1.0 - term * P1[ih - 1] );
			}
			ent_back *= term;

			
			ent_obj = 0.0;
			term = 0.5 / P2[it];
			for ( ih = Math.trunc(it + 1); ih < data.length; ih++ ){
				ent_obj -= norm_histo[ih] * Math.log ( 1.0 - term * P2[ih] );
			}
			ent_obj *= term;

			
			tot_ent = Math.abs ( ent_back - ent_obj );

			if ( tot_ent < min_ent ) {
				min_ent = tot_ent;
				threshold = Math.trunc(it);
			}
		}
		return Math.trunc(threshold);
	};
T.Triangle = function (data) {
		
		
		
		
		
		
		
		let min = Math.trunc(0), dmax = Math.trunc(0), max = Math.trunc(0), min2 = Math.trunc(0);
		for (let i = 0; i < data.length; i++) {
			if (data[i]>0){
				min = Math.trunc(i);
				break;
			}
		}
		if (min>0) min--; 

		
		
		
		
		
		for (let i = data.length - 1; i >0; i-- ) {
			if (data[i]>0){
				min2 = Math.trunc(i);
				break;
			}
		}
		if (min2<data.length - 1) min2++; 

		for (let i =0; i < data.length; i++) {
			if (data[i] >dmax) {
				max = Math.trunc(i);
				dmax = Math.trunc(data[i]);
			}
		}
		
		
		let inverted = false;
		if ((max-min)<(min2-max)){
			
			
			inverted = true;
			let left = Math.trunc(0);          
			let right = Math.trunc(data.length - 1); 
			while (left < right) {
				
				let temp = Math.trunc(data[left]); 
				data[left]  = data[right]; 
				data[right] = temp;
				
				left++;
				right--;
			}
			min = Math.trunc(data.length - 1-min2);
			max = Math.trunc(data.length - 1-max);
		}

		if (min == max){
			
			return Math.trunc(min);
		}

		
		let nx = 0, ny = 0, d = 0;
		
		nx = data[max];   
		ny = min - max;
		d = Math.sqrt(nx * nx + ny * ny);
		nx /= d;
		ny /= d;
		d = nx * min + ny * data[min];

		
		let split = Math.trunc(min);
		let splitDistance = 0;
		for (let i = min + 1; i <= max; i++) {
			let newDistance = nx * i + ny * data[i] - d;
			if (newDistance > splitDistance) {
				split = Math.trunc(i);
				splitDistance = newDistance;
			}
		}
		split--;

		if (inverted) {
			
			let left = Math.trunc(0); 
			let right = Math.trunc(data.length - 1);
			while (left < right) {
				let temp = Math.trunc(data[left]); 
				data[left]  = data[right]; 
				data[right] = temp;
				left++;
				right--;
			}
			return Math.trunc((data.length - 1-split));
		}
		else
			return Math.trunc(split);
	};
T.Yen = function (data) {
		
		
		
		
		
		
		
		
		
		
		
		
		let threshold = 0;
		let ih = 0, it = 0;
		let crit = 0;
		let max_crit = 0;
		let norm_histo = new Float64Array(data.length); 
		let P1 = new Float64Array(data.length); 
		let P1_sq = new Float64Array(data.length);
		let P2_sq = new Float64Array(data.length);

		let total = Math.trunc(0);
		for (ih = Math.trunc(0); ih < data.length; ih++ )
			total+=data[ih];

		for (ih = Math.trunc(0); ih < data.length; ih++ )
			norm_histo[ih] = data[ih]/total;

		P1[0]=norm_histo[0];
		for (ih = Math.trunc(1); ih < data.length; ih++ )
			P1[ih]= P1[ih-1] + norm_histo[ih];

		P1_sq[0]=norm_histo[0]*norm_histo[0];
		for (ih = Math.trunc(1); ih < data.length; ih++ )
			P1_sq[ih]= P1_sq[ih-1] + norm_histo[ih] * norm_histo[ih];

		P2_sq[data.length - 1] = 0.0;
		for ( ih = Math.trunc(data.length-2); ih >= 0; ih-- )
			P2_sq[ih] = P2_sq[ih + 1] + norm_histo[ih + 1] * norm_histo[ih + 1];

		
		threshold = Math.trunc(-1);
		max_crit = 4.9e-324;
		for ( it = Math.trunc(0); it < data.length; it++ ) {
			crit = -1.0 * (( P1_sq[it] * P2_sq[it] )> 0.0? Math.log( P1_sq[it] * P2_sq[it]):0.0) +  2 * ( ( P1[it] * ( 1.0 - P1[it] ) )>0.0? Math.log(  P1[it] * ( 1.0 - P1[it] ) ): 0.0);
			if ( crit > max_crit ) {
				max_crit = crit;
				threshold = Math.trunc(it);
			}
		}
		return Math.trunc(threshold);
	};

root.IJT = T; if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof self !== 'undefined' ? self : global);
/* ---------------- « Subtract Background » d'ImageJ (rolling ball, BackgroundSubtracter.java, domaine public), traduit ligne à ligne ---------------- */
(function (root) {
'use strict';
var B = {}, fr = Math.fround, FMAX = 3.4028234663852886e38;
B.ball = function (radius) {
  var shrink, trim; if (radius <= 10) { shrink = 1; trim = 24; } else if (radius <= 30) { shrink = 2; trim = 24; } else if (radius <= 100) { shrink = 4; trim = 32; } else { shrink = 8; trim = 40; }
  var sr = radius / shrink; if (sr < 1) sr = 1; var rsq = sr * sr, xtrim = Math.trunc(Math.trunc(trim * sr) / 100), half = Math.round(sr - xtrim), width = 2 * half + 1, data = new Float32Array(width * width);
  for (var y = 0, p = 0; y < width; y++) for (var x = 0; x < width; x++, p++) { var xv = x - half, yv = y - half, t = rsq - xv * xv - yv * yv; data[p] = t > 0 ? Math.sqrt(t) : 0; }
  return { data: data, width: width, shrinkFactor: shrink };
};
function filter3(px, length, p0, inc) { /* moyenne sur 3 pixels */
  var v3 = px[p0], v2 = v3, v1;
  for (var i = 0, p = p0; i < length; i++, p += inc) { v1 = v2; v2 = v3; if (i < length - 1) v3 = px[p + inc]; var mean = fr(fr(fr(v1 + v2) + v3) * fr(0.333333333)); if (!isNaN(mean)) px[p] = mean; }
}
B.filter3x3 = function (px, w, h) { for (var y = 0; y < h; y++) filter3(px, w, y * w, 1); for (var x = 0; x < w; x++) filter3(px, h, x, w); };
B.shrink = function (px, w, h, s) {
  var sw = Math.trunc((w + s - 1) / s), sh = Math.trunc((h + s - 1) / s), sp = new Float32Array(sw * sh);
  for (var ys = 0; ys < sh; ys++) for (var xs = 0; xs < sw; xs++) { var min = FMAX; for (var j = 0, y = s * ys; j < s && y < h; j++, y++) for (var k = 0, x = s * xs; k < s && x < w; k++, x++) { var t = px[x + y * w]; if (t < min) min = t; } sp[xs + ys * sw] = min; }
  return { px: sp, w: sw, h: sh };
};
B.rollBall = function (ball, px, width, height) {
  var zBall = ball.data, bw = ball.width, radius = Math.trunc(bw / 2), cache = new Float32Array(width * bw);
  for (var y = -radius; y < height + radius; y++) {
    var nw = (y + radius) % bw, nr = y + radius;
    if (nr < height) { cache.set(px.subarray(nr * width, nr * width + width), nw * width); for (var x = 0, p = nr * width; x < width; x++, p++) px[p] = -FMAX; }
    var y0 = y - radius; if (y0 < 0) y0 = 0; var yBall0 = y0 - y + radius, yend = y + radius; if (yend >= height) yend = height - 1;
    for (x = -radius; x < width + radius; x++) {
      var z = FMAX, x0 = x - radius; if (x0 < 0) x0 = 0; var xBall0 = x0 - x + radius, xend = x + radius; if (xend >= width) xend = width - 1;
      for (var yp = y0, yB = yBall0; yp <= yend; yp++, yB++) { var cp = (yp % bw) * width + x0; for (var xp = x0, bp = xBall0 + yB * bw; xp <= xend; xp++, cp++, bp++) { var zr = fr(cache[cp] - zBall[bp]); if (z > zr) z = zr; } }
      for (yp = y0, yB = yBall0; yp <= yend; yp++, yB++) for (xp = x0, p = xp + yp * width, bp = xBall0 + yB * bw; xp <= xend; xp++, p++, bp++) { var zMin = fr(z + zBall[bp]); if (px[p] < zMin) px[p] = zMin; }
    }
  }
};
function interp(idx, wts, length, smallLength, s) { for (var i = 0; i < length; i++) { var si = Math.trunc((i - Math.trunc(s / 2)) / s); if (si >= smallLength - 1) si = smallLength - 2; idx[i] = si; var d = fr(fr(fr(i + 0.5) / s) - fr(si + 0.5)); wts[i] = fr(1 - d); } }
B.enlarge = function (S, px, width, height, s) {
  var sp = S.px, sw = S.w, xi = new Int32Array(width), xw = new Float32Array(width), yi = new Int32Array(height), yw = new Float32Array(height); interp(xi, xw, width, sw, s); interp(yi, yw, height, S.h, s);
  var line0 = new Float32Array(width), line1 = new Float32Array(width), x;
  for (x = 0; x < width; x++) line1[x] = fr(fr(sp[xi[x]] * xw[x]) + fr(sp[xi[x] + 1] * fr(1 - xw[x])));
  var yl0 = -1;
  for (var y = 0; y < height; y++) {
    if (yl0 < yi[y]) { var sw2 = line0; line0 = line1; line1 = sw2; yl0++; var syp = (yi[y] + 1) * sw; for (x = 0; x < width; x++) line1[x] = fr(fr(sp[syp + xi[x]] * xw[x]) + fr(sp[syp + xi[x] + 1] * fr(1 - xw[x]))); }
    var wt = yw[y]; for (var x2 = 0, p = y * width; x2 < width; x2++, p++) px[p] = fr(fr(line0[x2] * wt) + fr(line1[x2] * fr(1 - wt)));
  }
};
/* fond (Float32) d'une image donnée en valeurs natives ; opt {light, presmooth (vrai par défaut)} */
B.background = function (values, w, h, radius, opt) {
  opt = opt || {}; var px = Float32Array.from(values), ball = B.ball(radius), invert = !!opt.light, i;
  if (invert) for (i = 0; i < px.length; i++) px[i] = -px[i];
  if (opt.presmooth !== false) B.filter3x3(px, w, h);
  if (ball.shrinkFactor > 1 && Math.min(w, h) >= 2 * ball.shrinkFactor) { var S = B.shrink(px, w, h, ball.shrinkFactor); B.rollBall(ball, S.px, S.w, S.h); B.enlarge(S, px, w, h, ball.shrinkFactor); } else B.rollBall(ball, px, w, h);
  if (invert) for (i = 0; i < px.length; i++) px[i] = -px[i];
  return px;
};
/* image moins fond, arrondie et bornée comme ImageJ (maxv = 255 ou 65535) */
B.subtract = function (values, w, h, radius, maxv, opt) {
  var bg = B.background(values, w, h, radius, opt), off = fr((opt && opt.light ? maxv : 0) + 0.5), out = new Float32Array(values.length);
  for (var p = 0; p < bg.length; p++) { var v = fr(fr(values[p] - bg[p]) + off); if (v < 0) v = 0; if (v > maxv) v = maxv; out[p] = Math.trunc(v); }
  return out;
};
root.IJB = B; if (typeof module !== 'undefined' && module.exports) module.exports = B;
})(typeof self !== 'undefined' ? self : global);
/* ---------------- « Watershed » binaire d'ImageJ (EDM.java + MaximumFinder.java, domaine public), traduit ligne à ligne ---------------- */
(function (root) {
'use strict';
var W = {}, fr = Math.fround, FMAX = 3.4028234663852886e38, NO_POINT = -1, SQRT2 = fr(1.4142135624);
var MAXIMUM = 1, LISTED = 2, PROCESSED = 4, MAX_AREA = 8, EQUAL = 16, MAX_POINT = 32, ELIMINATED = 64;
var DX = [0, 1, 1, 1, 0, -1, -1, -1], DY = [-1, -1, 0, 1, 1, 1, 0, -1];
/* carte de distance euclidienne exacte d'ImageJ ; mask : non nul = objet */
function minDist2(points, pPrev, pDiag, x, y, distSqr) {
  var p0 = points[x], nearest = p0, x1, y1, d;
  if (p0 !== NO_POINT) { x1 = p0 & 0xffff; y1 = (p0 >> 16) & 0xffff; d = (x - x1) * (x - x1) + (y - y1) * (y - y1); if (d < distSqr) distSqr = d; }
  if (pDiag !== p0 && pDiag !== NO_POINT) { x1 = pDiag & 0xffff; y1 = (pDiag >> 16) & 0xffff; d = (x - x1) * (x - x1) + (y - y1) * (y - y1); if (d < distSqr) { nearest = pDiag; distSqr = d; } }
  if (pPrev !== pDiag && pPrev !== NO_POINT) { x1 = pPrev & 0xffff; y1 = (pPrev >> 16) & 0xffff; d = (x - x1) * (x - x1) + (y - y1) * (y - y1); if (d < distSqr) { nearest = pPrev; distSqr = d; } }
  points[x] = nearest; return distSqr;
}
function edmLine(b, f, bufs, width, offset, y) {
  var points = bufs[0], pPrev = NO_POINT, pDiag = NO_POINT, pNext, x, d2;
  for (x = 0; x < width; x++, offset++) { pNext = points[x]; if (!b[offset]) points[x] = x | y << 16; else { d2 = minDist2(points, pPrev, pDiag, x, y, 2147483647); if (f[offset] > d2) f[offset] = d2; } pPrev = points[x]; pDiag = pNext; }
  offset--; points = bufs[1]; pPrev = NO_POINT; pDiag = NO_POINT;
  for (x = width - 1; x >= 0; x--, offset--) { pNext = points[x]; if (!b[offset]) points[x] = x | y << 16; else { d2 = minDist2(points, pPrev, pDiag, x, y, 2147483647); if (f[offset] > d2) f[offset] = d2; } pPrev = points[x]; pDiag = pNext; }
}
W.edm = function (mask, width, height) {
  var n = width * height, f = new Float32Array(n), bufs = [new Int32Array(width), new Int32Array(width)], i, y;
  for (i = 0; i < n; i++) if (mask[i]) f[i] = FMAX;
  bufs[0].fill(NO_POINT); bufs[1].fill(NO_POINT); for (y = 0; y < height; y++) edmLine(mask, f, bufs, width, y * width, y);
  bufs[0].fill(NO_POINT); bufs[1].fill(NO_POINT); for (y = height - 1; y >= 0; y--) edmLine(mask, f, bufs, width, y * width, y);
  for (i = 0; i < n; i++) f[i] = Math.sqrt(f[i]);
  return f;
};
/* recherche des maxima et segmentation (findMaxima, sortie SEGMENTED, isEDM = vrai, tolérance 0,5) */
W.segment = function (edm, width, height, tolerance) {
  tolerance = tolerance == null ? 0.5 : tolerance;
  var n = width * height, dirOffset = [-width, -width + 1, 1, width + 1, width, width - 1, -1, -width - 1], xmaxI = width - 1, ymaxI = height - 1;
  var shift = 0, mult = 1; do { shift++; mult *= 2; } while (mult < width); var XM = mult - 1, YM = ~XM, SH = shift;
  function isWithin(x, y, d) { switch (d) { case 0: return y > 0; case 1: return x < xmaxI && y > 0; case 2: return x < xmaxI; case 3: return x < xmaxI && y < ymaxI; case 4: return y < ymaxI; case 5: return x > 0 && y < ymaxI; case 6: return x > 0; case 7: return x > 0 && y > 0; } return false; }
  function trueH(x, y) {
    var offset = x + y * width, v = edm[offset];
    if (x === 0 || y === 0 || x === xmaxI || y === ymaxI || v === 0) return v;
    var tH = fr(v + fr(0.5 * SQRT2)), ridge = false;
    for (var d = 0; d < 4; d++) { var d2 = (d + 4) % 8, v1 = edm[offset + dirOffset[d]], v2 = edm[offset + dirOffset[d2]], hh; if (v >= v1 && v >= v2) { ridge = true; hh = fr(fr(v1 + v2) / 2); } else hh = Math.min(v1, v2); hh = fr(hh + (d % 2 === 0 ? 1 : SQRT2)); if (tH > hh) tH = hh; }
    if (!ridge) tH = v; return tH;
  }
  var types = new Uint8Array(n), gMin = FMAX, gMax = -FMAX, i, x, y, d;
  for (i = 0; i < n; i++) { var vv = edm[i]; if (gMin > vv) gMin = vv; if (gMax < vv) gMax = vv; }
  var maxPoints = [];
  if (gMax > gMin) { /* getSortedMaxPoints */
    for (y = 0; y < height; y++) for (x = 0, i = y * width; x < width; x++, i++) {
      var v = edm[i], vTrue = trueH(x, y); if (v === gMin) continue;
      var isMax = true, isInner = (y !== 0 && y !== ymaxI) && (x !== 0 && x !== xmaxI);
      for (d = 0; d < 8; d++) if (isInner || isWithin(x, y, d)) { var vN = edm[i + dirOffset[d]], vNT = trueH(x + DX[d], y + DY[d]); if (vN > v && vNT > vTrue) { isMax = false; break; } }
      if (isMax) types[i] = MAXIMUM;
    }
    var vFactor = fr(2e9 / fr(gMax - gMin));
    for (y = 0; y < height; y++) for (x = 0, i = y * width; x < width; x++, i++) if (types[i] === MAXIMUM) maxPoints.push({ v: Math.trunc(fr(fr(trueH(x, y) - gMin) * vFactor)), off: i });
    maxPoints.sort(function (a, b) { return a.v - b.v || a.off - b.off; });
  }
  var maxSortingError = fr(fr(1.1) * fr(SQRT2 / 2)), nMax = maxPoints.length, pList = new Int32Array(n), ftol = fr(tolerance);
  /* analyseAndMarkMaxima */
  for (var iMax = nMax - 1; iMax >= 0; iMax--) {
    var offset0 = maxPoints[iMax].off; if (types[offset0] & PROCESSED) continue;
    var x0 = offset0 % width, y0 = Math.trunc(offset0 / width), v0 = trueH(x0, y0), sortingError;
    do {
      pList[0] = offset0; types[offset0] |= (EQUAL | LISTED); var listLen = 1, listI = 0; sortingError = false; var maxPossible = true, xEqual = x0, yEqual = y0, nEqual = 1;
      do {
        var offset = pList[listI]; x = offset % width; y = Math.trunc(offset / width); isInner = (y !== 0 && y !== ymaxI) && (x !== 0 && x !== xmaxI);
        for (d = 0; d < 8; d++) {
          var offset2 = offset + dirOffset[d];
          if ((isInner || isWithin(x, y, d)) && (types[offset2] & LISTED) === 0) {
            if (edm[offset2] <= 0) continue;
            if (types[offset2] & PROCESSED) { maxPossible = false; break; }
            var x2 = x + DX[d], y2 = y + DY[d], v2 = trueH(x2, y2);
            if (v2 > fr(v0 + maxSortingError)) { maxPossible = false; break; }
            else if (v2 >= fr(v0 - ftol)) {
              if (v2 > v0) { sortingError = true; offset0 = offset2; v0 = v2; x0 = x2; y0 = y2; }
              pList[listLen] = offset2; listLen++; types[offset2] |= LISTED;
              if (v2 === v0) { types[offset2] |= EQUAL; xEqual += x2; yEqual += y2; nEqual++; }
            }
          }
        }
        listI++;
      } while (listI < listLen);
      if (sortingError) { for (listI = 0; listI < listLen; listI++) types[pList[listI]] = 0; }
      else {
        var resetMask = ~(maxPossible ? LISTED : (LISTED | EQUAL)); xEqual /= nEqual; yEqual /= nEqual; var minD2 = 1e20, nearestI = 0;
        for (listI = 0; listI < listLen; listI++) {
          offset = pList[listI]; x = offset % width; y = Math.trunc(offset / width); types[offset] &= resetMask; types[offset] |= PROCESSED;
          if (maxPossible) { types[offset] |= MAX_AREA; if (types[offset] & EQUAL) { var dd = (xEqual - x) * (xEqual - x) + (yEqual - y) * (yEqual - y); if (dd < minD2) { minD2 = dd; nearestI = listI; } } }
        }
        if (maxPossible) types[pList[nearestI]] |= MAX_POINT;
      }
    } while (sortingError);
  }
  if (nMax === 0) types.fill(PROCESSED | MAX_AREA);
  /* make8bit (isEDM : seuil 0,5, valeur minimale 1) */
  var threshold = 0.5, minValue = 1, off8 = minValue - (gMax - minValue) * (1 / 253 / 2 - 1e-6), factor = 253 / (gMax - minValue); if (factor > 1) factor = 1;
  var pixels = new Uint8Array(n);
  for (i = 0; i < n; i++) { var raw = edm[i]; if (raw < threshold) pixels[i] = 0; else if (types[i] & MAX_AREA) pixels[i] = 255; else { var q = 1 + Math.round((raw - off8) * factor); pixels[i] = q < 1 ? 1 : q <= 254 ? q : 254; } }
  /* cleanupMaxima */
  for (iMax = nMax - 1; iMax >= 0; iMax--) {
    offset0 = maxPoints[iMax].off; if (types[offset0] & (MAX_AREA | ELIMINATED)) continue;
    var level = pixels[offset0], loLevel = level + 1; pList[0] = offset0; types[offset0] |= LISTED; listLen = 1; var lastLen = 1; listI = 0; var saddleFound = false;
    while (!saddleFound && loLevel > 0) {
      loLevel--; lastLen = listLen; listI = 0;
      do {
        offset = pList[listI]; x = offset % width; y = Math.trunc(offset / width); isInner = (y !== 0 && y !== ymaxI) && (x !== 0 && x !== xmaxI);
        for (d = 0; d < 8; d++) {
          offset2 = offset + dirOffset[d];
          if ((isInner || isWithin(x, y, d)) && (types[offset2] & LISTED) === 0) {
            if ((types[offset2] & MAX_AREA) !== 0 || (((types[offset2] & ELIMINATED) !== 0) && pixels[offset2] >= loLevel)) { saddleFound = true; break; }
            else if (pixels[offset2] >= loLevel && (types[offset2] & ELIMINATED) === 0) { pList[listLen] = offset2; listLen++; types[offset2] |= LISTED; }
          }
        }
        if (saddleFound) break; listI++;
      } while (listI < listLen);
    }
    for (listI = 0; listI < listLen; listI++) types[pList[listI]] &= ~LISTED;
    for (listI = 0; listI < lastLen; listI++) { offset = pList[listI]; pixels[offset] = loLevel; types[offset] |= ELIMINATED; }
  }
  /* watershedSegment */
  var histogram = new Int32Array(256); for (i = 0; i < n; i++) histogram[pixels[i]]++;
  var arraySize = n - histogram[0] - histogram[255], coordinates = new Int32Array(Math.max(1, arraySize)), highest = 0, maxBin = 0, levelStart = new Int32Array(256), o = 0, v8;
  for (v8 = 1; v8 < 255; v8++) { levelStart[v8] = o; o += histogram[v8]; if (histogram[v8] > 0) highest = v8; if (histogram[v8] > maxBin) maxBin = histogram[v8]; }
  var levelOffset = new Int32Array(highest + 1);
  for (y = 0, i = 0; y < height; y++) for (x = 0; x < width; x++, i++) { v8 = pixels[i]; if (v8 > 0 && v8 < 255) { coordinates[levelStart[v8] + levelOffset[v8]] = x | y << SH; levelOffset[v8]++; } }
  var setPointList = new Int32Array(Math.max(1, Math.min(maxBin, Math.trunc((n + 2) / 3)))), table = new Int32Array(256), isSet = new Uint8Array(8), item, k, mk;
  for (item = 0; item < 256; item++) { /* makeFateTable */
    for (k = 0, mk = 1; k < 8; k++) { isSet[k] = (item & mk) === mk ? 1 : 0; mk *= 2; }
    for (k = 0, mk = 1; k < 8; k++) { if (isSet[(k + 4) % 8]) table[item] |= mk; mk *= 2; }
    for (k = 0; k < 8; k += 2) if (isSet[k]) { isSet[(k + 1) % 8] = 1; isSet[(k + 7) % 8] = 1; }
    var transitions = 0; for (k = 0; k < 8; k++) if (isSet[k] !== isSet[(k + 1) % 8]) transitions++;
    if (transitions >= 4) table[item] = 0;
  }
  function processLevel(pass, lStart, nPts) {
    var nChanged = 0, nUnchanged = 0;
    for (var ii = 0, p = lStart; ii < nPts; ii++, p++) {
      var xy = coordinates[p], px = xy & XM, py = (xy & YM) >> SH, of = px + py * width, index = 0;
      if (py > 0 && pixels[of - width] === 255) index ^= 1;
      if (px < xmaxI && py > 0 && pixels[of - width + 1] === 255) index ^= 2;
      if (px < xmaxI && pixels[of + 1] === 255) index ^= 4;
      if (px < xmaxI && py < ymaxI && pixels[of + width + 1] === 255) index ^= 8;
      if (py < ymaxI && pixels[of + width] === 255) index ^= 16;
      if (px > 0 && py < ymaxI && pixels[of + width - 1] === 255) index ^= 32;
      if (px > 0 && pixels[of - 1] === 255) index ^= 64;
      if (px > 0 && py > 0 && pixels[of - width - 1] === 255) index ^= 128;
      var m = 1 << pass; if ((table[index] & m) === m) setPointList[nChanged++] = of; else coordinates[lStart + (nUnchanged++)] = xy;
    }
    for (ii = 0; ii < nChanged; ii++) pixels[setPointList[ii]] = 255;
    return nChanged;
  }
  var seq = [7, 3, 1, 5, 0, 4, 2, 6];
  for (level = highest; level >= 1; level--) {
    var remaining = histogram[level], idle = 0;
    while (remaining > 0 && idle < 8) { var dIndex = 0; do { var nn = processLevel(seq[dIndex % 8], levelStart[level], remaining); remaining -= nn; if (nn > 0) idle = 0; dIndex++; } while (remaining > 0 && idle++ < 8); }
    if (remaining > 0 && level > 1) {
      var nextLevel = level; do nextLevel--; while (nextLevel > 1 && histogram[nextLevel] === 0);
      if (nextLevel > 0) {
        var newEnd = levelStart[nextLevel] + histogram[nextLevel];
        for (var i2 = 0, p2 = levelStart[level]; i2 < remaining; i2++, p2++) {
          var xy2 = coordinates[p2], qx = xy2 & XM, qy = (xy2 & YM) >> SH, pOff = qx + qy * width, addToNext = false;
          if (qx === 0 || qy === 0 || qx === width - 1 || qy === height - 1) addToNext = true;
          else for (d = 0; d < 8; d++) if (isWithin(qx, qy, d) && pixels[pOff + dirOffset[d]] === 0) { addToNext = true; break; }
          if (addToNext) coordinates[newEnd++] = xy2;
        }
        histogram[nextLevel] = newEnd - levelStart[nextLevel];
      }
    }
  }
  /* watershedPostProcess */
  for (i = 0; i < n; i++) if (pixels[i] < 255) pixels[i] = 0;
  return pixels;
};
/* masque (0/1) -> masque séparé (0/1), identique à Process > Binary > Watershed */
W.watershed = function (mask, width, height) {
  var seg = W.segment(W.edm(mask, width, height), width, height, 0.5), out = new Uint8Array(mask.length);
  for (var i = 0; i < out.length; i++) out[i] = mask[i] && seg[i] ? 1 : 0;
  return out;
};
root.IJW = W; if (typeof module !== 'undefined' && module.exports) module.exports = W;
})(typeof self !== 'undefined' ? self : global);
/* ---------------- « Analyze Particles » d'ImageJ (ParticleAnalyzer, Wand, PolygonRoi, EllipseFitter, Roi.getFeretValues ; domaine public) ---------------- */
(function (root) {
'use strict';
var P = {};
/* contour extérieur 8-connexe, comme Wand.traceEdge ; inside(x, y) -> booléen ; départ : premier pixel extérieur à droite du pixel de départ */
P.trace = function (inside, startX, startY) {
  var xs = [], ys = [], startDirection, x, y, direction;
  if (inside(startX, startY)) startDirection = 1; else { startDirection = 3; startY++; }
  x = startX; y = startY; direction = startDirection;
  var ins = function (px, py, d) { switch (d & 3) { case 0: return inside(px, py); case 1: return inside(px, py - 1); case 2: return inside(px - 1, py - 1); default: return inside(px - 1, py); } };
  do {
    var nd = direction + 1; do { if (ins(x, y, nd)) break; nd--; } while (nd >= direction);
    if (nd !== direction) { xs.push(x); ys.push(y); }
    switch (nd & 3) { case 0: x++; break; case 1: y--; break; case 2: x--; break; default: y++; }
    direction = nd;
  } while (x !== startX || y !== startY || (direction & 3) !== startDirection);
  if (xs[0] !== x) { xs.push(x); ys.push(y); }
  return { x: xs, y: ys };
};
P.tracedPerimeter = function (xp, yp) {
  var n = xp.length; if (n < 4) return 0; var sumdx = 0, sumdy = 0, nCorners = 0, dx1 = xp[0] - xp[n - 1], dy1 = yp[0] - yp[n - 1], side1 = Math.abs(dx1) + Math.abs(dy1), corner = false;
  for (var i = 0; i < n; i++) { var ni = i + 1 === n ? 0 : i + 1, dx2 = xp[ni] - xp[i], dy2 = yp[ni] - yp[i]; sumdx += Math.abs(dx1); sumdy += Math.abs(dy1); var side2 = Math.abs(dx2) + Math.abs(dy2); if (side1 > 1 || !corner) { corner = true; nCorners++; } else corner = false; dx1 = dx2; dy1 = dy2; side1 = side2; }
  return sumdx + sumdy - (nCorners * (2 - Math.sqrt(2)));
};
/* EllipseFitter.getEllipseParam ; mask : Uint8Array (width*height) du rectangle englobant, ou null */
P.ellipse = function (mask, width, height) {
  var sqrtPi = 1.772453851, HALFPI = 1.5707963267949, major, minor, angle, theta, tmp;
  if (!mask) { major = (width * 2) / sqrtPi; minor = (height * 2) / sqrtPi; angle = 0; if (major < minor) { tmp = major; major = minor; minor = tmp; angle = 90; } return { major: major, minor: minor, angle: angle }; }
  var xsum = 0, ysum = 0, x2sum = 0, y2sum = 0, xysum = 0, bitCount = 0;
  for (var y = 0; y < height; y++) { var bl = 0, xl = 0, off = y * width; for (var x = 0; x < width; x++) if (mask[off + x]) { bl++; xl += x; x2sum += x * x; } xsum += xl; ysum += bl * y; xysum += xl * y; y2sum += y * y * bl; bitCount += bl; }
  x2sum += 0.08333333 * bitCount; y2sum += 0.08333333 * bitCount;
  var n = bitCount, x1 = xsum / n, y1 = ysum / n, x2 = x2sum / n, y2 = y2sum / n, xy = xysum / n, u20 = x2 - x1 * x1, u02 = y2 - y1 * y1, u11 = xy - x1 * y1;
  var m4 = 4 * Math.abs(u02 * u20 - u11 * u11); if (m4 < 0.000001) m4 = 0.000001; var a11 = u02 / m4, a12 = u11 / m4, a22 = u20 / m4;
  tmp = a11 - a22; if (tmp === 0) tmp = 0.000001; theta = 0.5 * Math.atan(2 * a12 / tmp); if (theta < 0) theta += HALFPI;
  if (a12 > 0) theta += HALFPI; else if (a12 === 0) { if (a22 > a11) { theta = 0; tmp = a22; a22 = a11; a11 = tmp; } else if (a11 !== a22) theta = HALFPI; }
  tmp = Math.sin(theta); if (tmp === 0) tmp = 0.000001; var z = a12 * Math.cos(theta) / tmp;
  major = Math.sqrt(1 / Math.abs(a22 + z)); minor = Math.sqrt(1 / Math.abs(a11 - z)); var scale = Math.sqrt(bitCount / (Math.PI * major * minor)); major = major * scale * 2; minor = minor * scale * 2;
  angle = 180 * theta / Math.PI; if (angle === 180) angle = 0; if (major < minor) { tmp = major; major = minor; minor = tmp; }
  return { major: major, minor: minor, angle: angle };
};
P.hull = function (xs, ys) { /* enveloppe convexe (chaîne monotone) */
  var pts = xs.map(function (x, i) { return [x, ys[i]]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), cr = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }, lo = [], up = [], i;
  for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
  for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
  lo.pop(); up.pop(); return lo.concat(up);
};
P.polyArea = function (h) { var a = 0; for (var i = 0; i < h.length; i++) { var j = (i + 1) % h.length; a += h[i][0] * h[j][1] - h[j][0] * h[i][1]; } return Math.abs(a / 2); };
P.feret = function (h) {
  var d2 = 0, i, j; for (i = 0; i < h.length; i++) for (j = i + 1; j < h.length; j++) { var dx = h[i][0] - h[j][0], dy = h[i][1] - h[j][1], q = dx * dx + dy * dy; if (q > d2) d2 = q; }
  var minF = Number.MAX_VALUE, x0 = h[h.length - 1][0], y0 = h[h.length - 1][1];
  for (i = 0; i < h.length; i++) { var xp = x0, yp = y0; x0 = h[i][0]; y0 = h[i][1]; var xn = y0 - yp, yn = xp - x0, nf = 1 / Math.sqrt(xn * xn + yn * yn); xn *= nf; yn *= nf; var mx = 0; for (j = 0; j < h.length; j++) { var dist = Math.abs((h[j][0] - x0) * xn + (h[j][1] - y0) * yn); if (dist > mx) mx = dist; } if (mx < minF) minF = mx; }
  return { feret: Math.sqrt(d2), minFeret: minF };
};
/* mask : 0/1 ; meas : valeurs à mesurer (facultatif) ; opt {minArea, maxArea (px), excludeEdges, minCirc, maxCirc} ; mêmes objets, même ordre et mêmes mesures qu'ImageJ */
P.analyze = function (mask, meas, w, h, opt) {
  opt = opt || {}; var n = w * h, labels = new Int32Array(n), rows = [], stack = new Int32Array(n), id = 0, raw = 0, minA = opt.minArea || 0, maxA = opt.maxArea > 0 ? opt.maxArea : Infinity, minC = opt.minCirc || 0, maxC = opt.maxCirc == null ? 1 : opt.maxCirc;
  var tmp = new Int32Array(n);
  for (var sy = 0; sy < h; sy++) for (var sx = 0; sx < w; sx++) {
    var s0 = sy * w + sx; if (!mask[s0] || tmp[s0]) continue; raw++;
    var sp = 0, cnt = 0, minx = sx, maxx = sx, miny = sy, maxy = sy, sumx = 0, sumy = 0, sumv = 0, list = []; stack[sp++] = s0; tmp[s0] = raw;
    while (sp) { var p = stack[--sp], px = p % w, py = (p / w) | 0; list.push(p); if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
      for (var dy = -1; dy <= 1; dy++) { var yy = py + dy; if (yy < 0 || yy >= h) continue; for (var dx = -1; dx <= 1; dx++) { var xx = px + dx; if (xx < 0 || xx >= w) continue; var q = yy * w + xx; if (mask[q] && !tmp[q]) { tmp[q] = raw; stack[sp++] = q; } } } }
    if (opt.include) { /* trous inclus : intérieur du contour extérieur, comme le polygone tracé par ImageJ */
      var bw0 = maxx - minx + 3, bh0 = maxy - miny + 3, seen = new Uint8Array(bw0 * bh0), q2 = [0], qi = 0; seen[0] = 1;
      while (qi < q2.length) { var c0 = q2[qi++], cx = c0 % bw0, cy = (c0 / bw0) | 0, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]]; for (var ni = 0; ni < 4; ni++) { var ex2 = cx + nb[ni][0], ey2 = cy + nb[ni][1]; if (ex2 < 0 || ey2 < 0 || ex2 >= bw0 || ey2 >= bh0) continue; var ei = ey2 * bw0 + ex2; if (seen[ei]) continue; var gx = ex2 - 1 + minx, gy = ey2 - 1 + miny; if (gx >= minx && gx <= maxx && gy >= miny && gy <= maxy && tmp[gy * w + gx] === raw) continue; seen[ei] = 1; q2.push(ei); } }
      for (var fy = miny; fy <= maxy; fy++) for (var fx = minx; fx <= maxx; fx++) { var fp = fy * w + fx; if (tmp[fp] !== raw && !seen[(fy - miny + 1) * bw0 + fx - minx + 1]) { tmp[fp] = raw; list.push(fp); } } }
    var vmin = Infinity, vmax = -Infinity, sum2 = 0; cnt = list.length;
    for (var li = 0; li < cnt; li++) { var lp = list[li]; sumx += lp % w; sumy += (lp / w) | 0; if (meas) { var mv = meas[lp]; sumv += mv; sum2 += mv * mv; if (mv < vmin) vmin = mv; if (mv > vmax) vmax = mv; } }
    var include = true; if (opt.excludeEdges && (minx === 0 || miny === 0 || maxx === w - 1 || maxy === h - 1)) include = false;
    var cur = raw, inside = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h && tmp[y * w + x] === cur; }, ex = sx; do { ex++; } while (inside(ex, sy));
    var poly = P.trace(inside, ex, sy), perim = P.tracedPerimeter(poly.x, poly.y), circ = perim === 0 ? 0 : 4 * Math.PI * (cnt / (perim * perim));
    if (minC > 0 || maxC !== 1) { var c2 = circ; if (c2 > 1 && maxC <= 1) c2 = 1; if (c2 < minC || c2 > maxC) include = false; }
    if (!(cnt >= minA && cnt <= maxA && include)) continue;
    id++; var bw = maxx - minx + 1, bh = maxy - miny + 1, em = null;
    if (bw > 1 && bh > 1) { em = new Uint8Array(bw * bh); for (var k = 0; k < list.length; k++) { var pp = list[k]; em[((pp / w | 0) - miny) * bw + (pp % w) - minx] = 1; } }
    var el = P.ellipse(em, bw, bh), hull = P.hull(poly.x, poly.y), hullA = P.polyArea(hull), fe = P.feret(hull), mean = meas ? sumv / cnt : 0;
    for (k = 0; k < list.length; k++) labels[list[k]] = id;
    if (circ > 1) circ = 1;
    rows.push({ id: id, x: sumx / cnt + 0.5, y: sumy / cnt + 0.5, area: cnt, perim: perim, circ: circ, major: el.major, minor: el.minor, ar: el.major / el.minor, round: 4 * cnt / (Math.PI * el.major * el.major), angle: el.angle, solidity: cnt / hullA, feret: fe.feret, minFeret: fe.minFeret, mean: mean, rawInt: sumv, min: meas ? vmin : 0, max: meas ? vmax : 0, std: meas && cnt > 1 ? Math.sqrt(Math.max(0, (cnt * sum2 - sumv * sumv) / cnt / (cnt - 1))) : 0, ed: 2 * Math.sqrt(cnt / Math.PI), ecc: Math.sqrt(Math.max(0, 1 - Math.pow(el.minor / el.major, 2))), bx: minx, by: miny, bw: bw, bh: bh, xs: sx, ys: sy, poly: poly });
  }
  return { rows: rows, labels: labels };
};
root.IJP = P; if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof self !== 'undefined' ? self : global);
/* ---------------- « Gaussian Blur » et morphologie binaire d'ImageJ (GaussianBlur.java de M. Schmid, ByteProcessor.java ; domaine public), traduits ligne à ligne ---------------- */
(function (root) {
'use strict';
var G = {}, fr = Math.fround;
function makeGaussianKernel(sigma, accuracy, maxRadius) {
  var kRadius = Math.trunc(Math.ceil(sigma * Math.sqrt(-2 * Math.log(accuracy)))) + 1; if (maxRadius < 50) maxRadius = 50; if (kRadius > maxRadius) kRadius = maxRadius;
  var k0 = new Float32Array(kRadius), k1 = new Float32Array(kRadius), i;
  for (i = 0; i < kRadius; i++) k0[i] = Math.exp(-0.5 * i * i / sigma / sigma);
  if (kRadius < maxRadius && kRadius > 3) { var sqrtSlope = Number.MAX_VALUE, r = kRadius; while (r > Math.trunc(kRadius / 2)) { r--; var a = Math.sqrt(k0[r]) / (kRadius - r); if (a < sqrtSlope) sqrtSlope = a; else break; } for (var r1 = r + 2; r1 < kRadius; r1++) k0[r1] = (kRadius - r1) * (kRadius - r1) * sqrtSlope * sqrtSlope; }
  var sum; if (kRadius < maxRadius) { sum = k0[0]; for (i = 1; i < kRadius; i++) sum += 2 * k0[i]; } else sum = sigma * Math.sqrt(2 * Math.PI);
  var rsum = 0.5 + 0.5 * k0[0] / sum; for (i = 0; i < kRadius; i++) { var v = k0[i] / sum; k0[i] = v; rsum -= v; k1[i] = rsum; }
  return [k0, k1];
}
function makeDownscaleKernel(u) { var mid = Math.trunc(u * 3 / 2), k = new Float32Array(3 * u), i, x, v; for (i = 0; i <= Math.trunc(u / 2); i++) { x = i / u; v = fr((0.75 - x * x) / u); k[mid - i] = v; k[mid + i] = v; } for (i = Math.trunc(u / 2) + 1; i < Math.trunc((u * 3 + 1) / 2); i++) { x = i / u; v = fr((0.125 + 0.5 * (x - 1) * (x - 2)) / u); k[mid - i] = v; k[mid + i] = v; } return k; }
function makeUpscaleKernel(u) { var k = new Float32Array(4 * u), mid = 2 * u, i, x, v; k[0] = 0; for (i = 0; i < u; i++) { x = i / u; v = fr(2 / 3 - x * x * (1 - 0.5 * x)); k[mid + i] = v; k[mid - i] = v; } for (i = u; i < 2 * u; i++) { x = i / u; v = fr((2 - x) * (2 - x) * (2 - x) / 6); k[mid + i] = v; k[mid - i] = v; } return k; }
function downscaleLine(pixels, cache, kernel, reduceBy, pixel0, unscaled0, length, pointInc, newLength) {
  var p = pixel0 + pointInc * (unscaled0 - Math.trunc(reduceBy * 3 / 2)), pLast = pixel0 + pointInc * (length - 1);
  for (var xout = -1; xout <= newLength; xout++) { var sum0 = 0, sum1 = 0, sum2 = 0;
    for (var x = 0; x < reduceBy; x++, p += pointInc) { var v = pixels[p < pixel0 ? pixel0 : (p > pLast ? pLast : p)]; sum0 = fr(sum0 + fr(v * kernel[x + 2 * reduceBy])); sum1 = fr(sum1 + fr(v * kernel[x + reduceBy])); sum2 = fr(sum2 + fr(v * kernel[x])); }
    if (xout > 0) cache[xout - 1] = fr(cache[xout - 1] + sum0); if (xout >= 0 && xout < newLength) cache[xout] = fr(cache[xout] + sum1); if (xout + 1 < newLength) cache[xout + 1] = sum2; }
}
function upscaleLine(cache, pixels, kernel, reduceBy, pixel0, unscaled0, writeFrom, writeTo, pointInc) {
  var p = pixel0 + pointInc * writeFrom;
  for (var xout = writeFrom; xout < writeTo; xout++, p += pointInc) { var q = xout - unscaled0 + reduceBy - 1, xin = Math.trunc(q / reduceBy), x = reduceBy - 1 - q % reduceBy;
    pixels[p] = fr(fr(fr(fr(cache[xin - 2] * kernel[x]) + fr(cache[xin - 1] * kernel[x + reduceBy])) + fr(cache[xin] * kernel[x + 2 * reduceBy])) + fr(cache[xin + 1] * kernel[x + 3 * reduceBy])); }
}
function convolveLine(input, pixels, kernel, readFrom, readTo, writeFrom, writeTo, point0, pointInc) {
  var length = input.length, first = input[0], last = input[length - 1], kern = kernel[0], kern0 = kern[0], kernSum = kernel[1], kRadius = kern.length, firstPart = kRadius < length ? kRadius : length, p = point0 + writeFrom * pointInc, i = writeFrom, result, k, v;
  for (; i < firstPart; i++, p += pointInc) { result = fr(input[i] * kern0); result = fr(result + fr(kernSum[i] * first)); if (i + kRadius > length) result = fr(result + fr(kernSum[length - i - 1] * last));
    for (k = 1; k < kRadius; k++) { v = 0; if (i - k >= 0) v = fr(v + input[i - k]); if (i + k < length) v = fr(v + input[i + k]); result = fr(result + fr(kern[k] * v)); } pixels[p] = result; }
  var iEndInside = length - kRadius < writeTo ? length - kRadius : writeTo;
  for (; i < iEndInside; i++, p += pointInc) { result = fr(input[i] * kern0); for (k = 1; k < kRadius; k++) result = fr(result + fr(kern[k] * fr(input[i - k] + input[i + k]))); pixels[p] = result; }
  for (; i < writeTo; i++, p += pointInc) { result = fr(input[i] * kern0); if (i < kRadius) result = fr(result + fr(kernSum[i] * first)); if (i + kRadius >= length) result = fr(result + fr(kernSum[length - i - 1] * last));
    for (k = 1; k < kRadius; k++) { v = 0; if (i - k >= 0) v = fr(v + input[i - k]); if (i + k < length) v = fr(v + input[i + k]); result = fr(result + fr(kern[k] * v)); } pixels[p] = result; }
}
function blur1Direction(pixels, width, height, sigma, accuracy, xDirection) {
  var UP = 2, MINS = 4, length = xDirection ? width : height, pointInc = xDirection ? 1 : width, lineInc = xDirection ? width : 1, lineTo = xDirection ? height : width, writeFrom = 0, writeTo = length;
  var down = sigma > 2 * MINS + 0.5, reduceBy = down ? Math.min(Math.trunc(Math.floor(sigma / MINS)), length) : 1, sigmaGauss = down ? Math.sqrt(sigma * sigma / (reduceBy * reduceBy) - 1 / 3 - 1 / 4) : sigma;
  var maxLength = down ? Math.trunc((length + reduceBy - 1) / reduceBy) + 2 * (UP + 1) : length, gk = makeGaussianKernel(sigmaGauss, accuracy, maxLength), kRadius = gk[0].length * reduceBy;
  var readFrom = writeFrom - kRadius < 0 ? 0 : writeFrom - kRadius, readTo = writeTo + kRadius > length ? length : writeTo + kRadius, newLength = down ? Math.trunc((readTo - readFrom + reduceBy - 1) / reduceBy) + 2 * (UP + 1) : length, unscaled0 = readFrom - (UP + 1) * reduceBy;
  var dk = down ? makeDownscaleKernel(reduceBy) : null, uk = down ? makeUpscaleKernel(reduceBy) : null, cache1 = new Float32Array(newLength), cache2 = down ? new Float32Array(newLength) : null;
  for (var line = 0; line < lineTo; line++) { var pixel0 = line * lineInc;
    if (down) { downscaleLine(pixels, cache1, dk, reduceBy, pixel0, unscaled0, length, pointInc, newLength); convolveLine(cache1, cache2, gk, 0, newLength, 1, newLength - 1, 0, 1); upscaleLine(cache2, pixels, uk, reduceBy, pixel0, unscaled0, writeFrom, writeTo, pointInc); }
    else { var p = pixel0 + readFrom * pointInc; for (var i = readFrom; i < readTo; i++, p += pointInc) cache1[i] = pixels[p]; convolveLine(cache1, pixels, gk, readFrom, readTo, writeFrom, writeTo, pixel0, pointInc); } }
}
/* values : entiers (8 ou 16 bits) ou flottants ; maxv : 255, 65535, ou 0 pour une image flottante (pas d'arrondi) */
G.blur = function (values, w, h, sigma, maxv) {
  var px = Float32Array.from(values), acc = maxv === 255 ? 0.002 : 0.0002;
  if (sigma > 0) { blur1Direction(px, w, h, sigma, acc, true); blur1Direction(px, w, h, sigma, acc, false); }
  if (maxv) for (var i = 0; i < px.length; i++) { var v = fr(px[i] + 0.5); if (v < 0) v = 0; if (v > maxv) v = maxv; px[i] = Math.trunc(v); }
  return px;
};
/* « Unsharp Mask » d'ImageJ : flou gaussien de précision 0,01 puis (image - poids * flou) / (1 - poids) en flottant simple précision */
G.unsharp = function (values, w, h, sigma, weight, maxv) { var px = Float32Array.from(values), snap = Float32Array.from(values), wt = fr(weight), den = fr(1 - wt), i, v;
  if (sigma > 0) { blur1Direction(px, w, h, sigma, 0.01, true); blur1Direction(px, w, h, sigma, 0.01, false); }
  for (i = 0; i < px.length; i++) px[i] = fr(fr(snap[i] - fr(wt * px[i])) / den);
  if (maxv) for (i = 0; i < px.length; i++) { v = fr(px[i] + 0.5); if (v < 0) v = 0; if (v > maxv) v = maxv; px[i] = Math.trunc(v); }
  return px; };
/* filtres de rang d'ImageJ (RankFilters) : noyau circulaire, bords prolongés par le pixel le plus proche ; type 'mean' ou 'median' */
function lineRadii(radius) { if (radius >= 1.5 && radius < 1.75) radius = 1.75; else if (radius >= 2.5 && radius < 2.85) radius = 2.85; var r2 = Math.trunc(radius * radius) + 1, kr = Math.trunc(Math.sqrt(r2 + 1e-10)), rows = [];
  for (var y = -kr; y <= kr; y++) rows.push(y === 0 ? kr : Math.trunc(Math.sqrt(r2 - y * y + 1e-10))); return { kr: kr, dx: rows }; }
G.rank = function (values, w, h, radius, type, maxv) { var K = lineRadii(radius), kr = K.kr, n = 0, out = new Float32Array(values.length), x, y, ky, kx, v; K.dx.forEach(function (d) { n += 2 * d + 1; });
  var pw = w + 2 * kr, ph = h + 2 * kr, pad = new Float32Array(pw * ph); for (y = 0; y < ph; y++) { var sy = y - kr < 0 ? 0 : y - kr >= h ? h - 1 : y - kr; for (x = 0; x < pw; x++) { var sx = x - kr < 0 ? 0 : x - kr >= w ? w - 1 : x - kr; pad[y * pw + x] = values[sy * w + sx]; } }
  var buf = new Float32Array(n), half = n >> 1;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var c = 0, s = 0; for (ky = -kr; ky <= kr; ky++) { var d = K.dx[ky + kr], o = (y + kr + ky) * pw + x + kr; if (type === 'mean') for (kx = -d; kx <= d; kx++) s += pad[o + kx]; else for (kx = -d; kx <= d; kx++) buf[c++] = pad[o + kx]; }
    if (type === 'mean') v = fr(s / n); else { buf.sort(); v = buf[half]; } if (maxv) { v = Math.trunc(fr(v + 0.5)); if (v > maxv) v = maxv; } out[y * w + x] = v; }
  return out; };
/* morphologie binaire d'ImageJ (count = 1, bords non complétés) ; mask 0/1 */
function pass(mask, w, h, erode) { var out = new Uint8Array(mask.length), x, y, p, dx, dy, hit;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) { p = y * w + x;
    if (erode) { if (!mask[p]) continue; hit = false; for (dy = -1; dy <= 1 && !hit; dy++) for (dx = -1; dx <= 1; dx++) { var xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h || !mask[yy * w + xx]) { hit = true; break; } } out[p] = hit ? 0 : 1; }
    else { if (mask[p]) { out[p] = 1; continue; } hit = false; for (dy = -1; dy <= 1 && !hit; dy++) for (dx = -1; dx <= 1; dx++) { var x2 = x + dx, y2 = y + dy; if (x2 >= 0 && y2 >= 0 && x2 < w && y2 < h && mask[y2 * w + x2]) { hit = true; break; } } out[p] = hit ? 1 : 0; } }
  return out; }
G.morph = function (mask, w, h, mode, n) { var m = mask, i; n = n || 1; var it = function (e) { for (i = 0; i < n; i++) m = pass(m, w, h, e); };
  if (mode === 'erode') it(true); else if (mode === 'dilate') it(false); else if (mode === 'open') { it(true); it(false); } else if (mode === 'close') { it(false); it(true); } return m; };
root.IJG = G; if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof self !== 'undefined' ? self : global);
/* conversion 8 bits d'ImageJ : (int)((v-min)*256/(max-min+1)+0.5) pour les entiers, (r+g+b)/3 pour la couleur */
(function (root) {
  root.IJ8 = {
    fromRaw: function (raw) { var n = raw.length, mn = Infinity, mx = -Infinity, i, v, o = new Float32Array(n); for (i = 0; i < n; i++) { v = raw[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      var isF = raw instanceof Float32Array || raw instanceof Float64Array, sc = isF ? 256 / (mx - mn || 1) : 256 / (mx - mn + 1);
      for (i = 0; i < n; i++) { v = raw[i] - mn; if (v < 0) v = 0; v = Math.trunc(v * sc + 0.5); o[i] = v > 255 ? 255 : v; } return o; },
    fromRGBA: function (rgba, n, ch) { var o = new Float32Array(n), i, k = ch === 'r' ? 0 : ch === 'g' ? 1 : ch === 'b' ? 2 : -1; if (k >= 0) for (i = 0; i < n; i++) o[i] = rgba[i * 4 + k]; else for (i = 0; i < n; i++) o[i] = Math.trunc((rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 3); return o; },
    ints: function (g) { var o = new Float32Array(g.length), v; for (var i = 0; i < g.length; i++) { v = Math.round(g[i]); o[i] = v < 0 ? 0 : v > 255 ? 255 : v; } return o; }
  };
})(typeof self !== 'undefined' ? self : global);
