import './find-quality-pros.css';

type Props = {
  areas: string[];
  services: { id: string; title: string }[];
};

export function FindQualityPros({areas,services}:Props){
  const locations=[...new Set(areas.filter(Boolean))].sort();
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
        <input name="area" list="qc-find-areas" placeholder="Enter your city" maxLength={150}/>
        <datalist id="qc-find-areas">
          {locations.map(area=><option key={area} value={area}/>)}
        </datalist>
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