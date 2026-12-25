import './find-quality-pros.css';

type Props = {
  areas: string[];
  services: { id: string; title: string }[];
};

export function FindQualityPros({services}:Props){
  const locations=["Toronto, ON","Vaughan, ON","Pickering, ON","Scarborough, ON","Mississauga, ON","Oakville, ON","Aurora, ON","Markham, ON","Brampton, ON","Richmond Hill, ON","Nobleton, ON","Woodbridge, ON","Etobicoke, ON","Kleinburg, ON","East York, ON"];
  return <section className="qc-find-pros" aria-labelledby="qc-find-pros-title">
    <div className="qc-find-illustration" aria-hidden="true">
      <div className="qc-find-mini qc-find-mini-left"><span>✓</span><i/><i/></div>
      <div className="qc-find-mini qc-find-mini-right"><span>✓</span><i/><i/></div>
      <div className="qc-find-mini qc-find-mini-main">
        <span>✓</span>
        <strong>Quality Pros</strong>
        <small>Find your professional</small>
      </div>
    </div>
    <h2 id="qc-find-pros-title">Find top-tier pros near you</h2>
    <form action="/pros" method="get">
      <input type="hidden" name="view" value="results"/>
      <label>
        <span>Location</span>
        <select name="area" defaultValue="" required aria-label="Select your city">
          <option value="" disabled>Enter your city</option>
          {locations.map(area=><option key={area} value={area}>{area}</option>)}
        </select>
      </label>
      <label>
        <span>Professional category</span>
        <select name="service" defaultValue="">
          <option value="">All professionals</option>
          {services.map(service=><option key={service.id} value={service.id}>{service.title}</option>)}
        </select>
      </label>
      <button type="submit">Find Quality Pros</button>
    </form>
  </section>;
}