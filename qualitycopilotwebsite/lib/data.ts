import type { Project } from './project-types';
/* Illustrative preview only. Replace these arrays with admin/API records in Next.js. */
export const data = {
 categories:[['kitchens','Kitchens','kitchen','kitchen'],['bathrooms','Bathrooms','bathroom','bath'],['living-rooms','Living Rooms','living','sofa'],['bedrooms','Bedrooms','bedroom','bed'],['outdoor','Outdoor & Garden','garden','plant'],['renovation','Renovation','kitchen-after','tools'],['interiors','Interiors','dining','door'],['exteriors','Exteriors','modern-home','house']].map(([id,name,image,icon])=>({id,name,image:`/images/${image}.webp`,icon})),
 projects: ([
  ['modern-home','Modern Family Home','exteriors','Residential',['modern-home','living','bedroom','dining','kitchen','garden']],
  ['organic-kitchen','Organic Modern Kitchen','kitchens','Interior',['kitchen','dining','kitchen-after']],
  ['garden-retreat','Garden Retreat','outdoor','Landscape',['garden','hero']],
  ['spa-bath','Spa-Inspired Bathroom','bathrooms','Interior',['bathroom']],
  ['calm-bedroom','A Calm Bedroom','bedrooms','Interior',['bedroom','interior']],
  ['warm-living','Warm Living Space','living-rooms','Residential',['living','dining','interior']],
  ['kitchen-renovation','Kitchen Transformation','renovation','Renovation',['kitchen-after','kitchen-before','kitchen']],
  ['natural-dining','Natural Dining Room','interiors','Interior',['dining','interior']],
 ] as [string, string, string, string, string[]][]).map(([id,title,category,type,images]): Project => {
   const photos = images as string[];
   return {
     id, title, category, type, image: `/images/${photos[0]}.webp`,
     description: 'An illustrative concept exploring thoughtful materials, natural light and functional design.',
     gallery: photos.map((image, index) => ({ id: `${id}-photo-${index + 1}`, src: `/images/${image}.webp`, alt: `${title} — ${image.replaceAll('-', ' ')}`, caption: `${image.replaceAll('-', ' ')} · Design concept` })),
     comparisons: id === 'kitchen-renovation' ? [
       { id: 'kitchen-main', title: 'Kitchen renovation concept', before: { id: 'before-main', src: '/images/kitchen-before.webp', alt: 'Kitchen before renovation' }, after: { id: 'after-main', src: '/images/kitchen-after.webp', alt: 'Kitchen after renovation' } },
       { id: 'kitchen-materials', title: 'Kitchen materials concept', before: { id: 'before-materials', src: '/images/kitchen.webp', alt: 'Original kitchen materials concept' }, after: { id: 'after-materials', src: '/images/kitchen-after.webp', alt: 'Updated kitchen materials concept' } },
     ] : [],
   };
 }),
 services:[{title:'Home Design',icon:'house',description:'Plan thoughtful spaces.'},{title:'Interior Design',icon:'sofa',description:'Create comfortable interiors.'},{title:'Renovation',icon:'tools',description:'Transform existing spaces.'},{title:'Landscaping',icon:'plant',description:'Design outdoor living areas.'}],
 courses:[{id:'design',title:'Home Design Fundamentals',image:'/images/modern-home.webp',description:'Space planning, design principles and project workflows.',modules:['Design principles','Space planning','Materials and finishes','Practical project']},{id:'renovation',title:'Renovation & Construction',image:'/images/kitchen.webp',description:'Learn renovation planning and practical project execution.',modules:['Scope and estimates','Site planning','Quality and safety','Project delivery']},{id:'business',title:'Contractor Business Training',image:'/images/training-contractor.webp',description:'Learn client communication, estimating and business operations.',modules:['Client consultations','Estimating and proposals','Project management','Business readiness']}],
 professionals:[], hero:[{image:'/images/hero.webp',label:'Garden Design',preview:'/images/garden.webp'},{image:'/images/modern-home.webp',label:'Residential Design',preview:'/images/modern-home.webp'},{image:'/images/kitchen.webp',label:'Kitchen Design',preview:'/images/kitchen.webp'}]
};

export type { Project } from './project-types';


