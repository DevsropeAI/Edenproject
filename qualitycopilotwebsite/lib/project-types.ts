export interface ProjectPhoto {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  description?: string;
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
  /** Category slugs the project belongs to: its own and its main category. */
  categoryPath?: string[];
  type: string;
  image: string;
  description: string;
  gallery: ProjectPhoto[];
  comparisons: BeforeAfterPair[];
  location?: string;
  designer?: string;
  style?: string;
}

/** Website category (main category or subcategory). */
export interface ProjectCategory {
  id: string;
  name: string;
  image: string;
  icon: string;
  parent: string | null;
  projectCount?: number;
}

export const inCategory = (project: Project, slug: string) => (project.categoryPath ?? [project.category]).includes(slug);

export function projectPhotos(project: Project): ProjectPhoto[] {
  return project.gallery.length ? project.gallery : [{ id: 'cover', src: project.image, alt: project.title }];
}
