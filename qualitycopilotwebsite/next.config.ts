import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async headers(){
    return process.env.SEARCH_INDEXING_ENABLED==='true'?[]:[{
      source:'/:path*',
      headers:[{key:'X-Robots-Tag',value:'noindex, noimageindex'}],
    }];
  },
};
export default nextConfig;
