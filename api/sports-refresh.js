import {sportsAdmin} from './sports-admin.js';
import releaseRefresh from '../lib/release-refresh.js';
export default async (req,res)=>{
 if(req.query?.task==='releases')return releaseRefresh(req,res);
 return sportsAdmin(req,res,{refresh:true});
};
