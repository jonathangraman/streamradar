import {createOpenAI} from '@ai-sdk/openai';

export function createOpenAIModel(id,{apiKey=process.env.OPENAI_API_KEY?.trim(),fetchImpl=fetch}={}){
 return createOpenAI({baseURL:'https://api.openai.com/v1',apiKey,fetch:fetchImpl}).responses(id);
}
