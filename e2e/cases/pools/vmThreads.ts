import { vmThreads } from "../configs.ts";
import { pooledCase } from "./_meta.ts";

export default pooledCase(vmThreads);
