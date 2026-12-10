import {sportsAdmin} from './sports-admin.js';

export default (req, res) => sportsAdmin(req, res, {refresh: true});
