"use client";

import styles from './business-questionnaire.module.css';
import IndustryDropdown from './industry-dropdown';

export const questionnaireSteps=[
  'Main industry',
  'Project purpose',
  'Business operations',
  'Business workflow'
];

export const initialQuestionnaire={
  projectPurpose:'',
  annualRevenue:'',
  employeeRange:'',
  nextProjectTiming:'',
  currentTools:[]
};

const industries=[
  'General Contractors',
  'Kitchen & Bath Remodelers',
  'Home Builders',
  'Interior Designers & Decorators',
  'Painting Contractors',
  'Paint & Wall Covering Dealers',
  'Landscaping Contractors',
  'Hardscaping Contractors',
  'Roofing Contractors',
  'Electrical Contractors',
  'Plumbing Contractors',
  'HVAC Contractors',
  'Flooring Contractors',
  'Cleaning Services',
  'Snow Removal Services',
  'Property Maintenance',
  'Handyman Services',
  'Renovation Contractors'
];

const revenueOptions=[
  '<$500K',
  '$500K - $2M',
  '$2M - $5M',
  '$5M - $25M',
  '$25M - $100M',
  '$100M+',
  'Prefer not to say'
];

const employeeOptions=[
  'Just me',
  '2-10',
  '11-50',
  '51-200',
  '201+'
];

const timingOptions=[
  'Within the next week',
  'Within the next month',
  'Within the next 6 months',
  'Unsure / No plan'
];

const toolOptions=[
  'Pen and paper or spreadsheets',
  'Project management software',
  'Accounting software',
  'CRM or scheduling software',
  'Other software',
  'No tools currently'
];

function Choices({label,options,value,onChange,multiple=false,columns=false}){
  return (
    <section className={styles.question}>
      <h3>{label}</h3>
      <div
        role="group"
        aria-label={label}
        className={columns?styles.columns:styles.choices}
      >
        {options.map(option=>{
          const selected=multiple?value.includes(option):value===option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              className={styles.choice}
              onClick={()=>onChange(option)}
            >
              {option}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function BusinessQuestionnaire({
  index,
  direction,
  profile,
  questionnaire,
  onIndustry,
  onChange
}){
  function toggleTool(option){
    const current=questionnaire.currentTools;

    if(current.includes(option)){
      onChange('currentTools',current.filter(item=>item!==option));
      return;
    }

    if(option==='No tools currently'){
      onChange('currentTools',[option]);
      return;
    }

    onChange('currentTools',[
      ...current.filter(item=>item!=='No tools currently'),
      option
    ]);
  }

  return (
    <div className={styles.container}>
      <div
        className={styles.progress}
        role="progressbar"
        aria-label="Business questionnaire progress"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={index+1}
      >
        <span style={{width:((index+1)/4*100)+'%'}}/>
      </div>

      <div
        key={index}
        className={direction==='back'?styles.slideBack:styles.slideForward}
      >
        {index===0&&(
          <>
            <p className={styles.description}>
              Tell us about the contractor's main industry.
            </p>

            <section className={styles.question}>
              <label htmlFor="contractor-main-industry">
                What is the company's main industry of work?
              </label>

              <IndustryDropdown value={profile.industry} options={industries} onChange={onIndustry}/>

              <small>
                Choose a suggested industry or enter a different one.
              </small>
            </section>
          </>
        )}

        {index===1&&(
          <>
            <section className={styles.question}>
              <h3>Company's main industry</h3>
              <div className={styles.selectedIndustry}>
                {profile.industry}
              </div>
            </section>

            <Choices
              label="What type of projects will the contractor manage?"
              options={['Client projects','Personal projects']}
              value={questionnaire.projectPurpose}
              onChange={value=>onChange('projectPurpose',value)}
              columns
            />
          </>
        )}

        {index===2&&(
          <>
            <p className={styles.description}>
              Tell us about the company's size and capacity.
            </p>

            <Choices
              label="What's the company's annual revenue?"
              options={revenueOptions}
              value={questionnaire.annualRevenue}
              onChange={value=>onChange('annualRevenue',value)}
            />

            <Choices
              label="How many people work at the company?"
              options={employeeOptions}
              value={questionnaire.employeeRange}
              onChange={value=>onChange('employeeRange',value)}
            />
          </>
        )}

        {index===3&&(
          <>
            <p className={styles.description}>
              Share more about the contractor's current workflow.
            </p>

            <Choices
              label="When will the next project start?"
              options={timingOptions}
              value={questionnaire.nextProjectTiming}
              onChange={value=>onChange('nextProjectTiming',value)}
              columns
            />

            <Choices
              label="What tools does the company use today?"
              options={toolOptions}
              value={questionnaire.currentTools}
              onChange={toggleTool}
              multiple
            />

            <small>Select all that apply.</small>
          </>
        )}
      </div>
    </div>
  );
}