export interface ProjectPhoto {
  id: string;
  src: string;
  alt: string;
  caption?: string;
}

export interface BeforeAfterPair {
  id: string;
  title: string;
  before: ProjectPhoto;
  after: ProjectPhoto;
}

/** Public, published project record supplied by the future backend. */
export interface Project {
  id: string;
  title: string;
  category: string;
  type: string;
  image: string;
  description: string;
  gallery: ProjectPhoto[];
  comparisons: BeforeAfterPair[];
  location?: string;
  designer?: string;
  style?: string;
}

export function projectPhotos(project: Project): ProjectPhoto[] {
  return project.gallery.length ? project.gallery : [{ id: 'cover', src: project.image, alt: project.title }];
}
