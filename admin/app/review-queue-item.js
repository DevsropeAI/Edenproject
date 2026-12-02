'use client';
import {createContext,useContext,useState} from 'react';
const ReviewQueueContext=createContext(null);
export const useReviewQueue=()=>useContext(ReviewQueueContext);
export default function ReviewQueueItem({children}){
  const [reviewed,setReviewed]=useState(false);
  if(reviewed)return <p role="status" className="review-complete">Review approved. Request moved out of this queue. <a href="/?section=Orders">View Orders</a></p>;
  return <ReviewQueueContext.Provider value={()=>setReviewed(true)}>{children}</ReviewQueueContext.Provider>;
}
