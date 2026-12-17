export function assignedDate(task){
  if(task?.workDate&&/^\d{4}-\d{2}-\d{2}$/.test(task.workDate)){
    return task.workDate;
  }

  const value=task?.startsAt||task?.endsAt;

  if(!value)return '';

  const date=new Date(value);

  if(!Number.isFinite(date.getTime()))return '';

  try{
    const parts=new Intl.DateTimeFormat('en-CA',{
      year:'numeric',
      month:'2-digit',
      day:'2-digit',
      timeZone:task.timeZone||'UTC'
    }).formatToParts(date);

    const part=type=>parts.find(p=>p.type===type)?.value;

    return `${part('year')}-${part('month')}-${part('day')}`;
  }catch{
    return date.toISOString().slice(0,10);
  }
}

export function formatAssignedDate(task){
  const value=assignedDate(task);

  if(!value)return 'Not assigned';

  const date=new Date(value+'T00:00:00Z');

  if(!Number.isFinite(date.getTime()))return 'Not assigned';

  return new Intl.DateTimeFormat('en-CA',{
    weekday:'short',
    year:'numeric',
    month:'short',
    day:'numeric',
    timeZone:'UTC'
  }).format(date);
}