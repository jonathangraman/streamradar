import test from 'node:test';
import assert from 'node:assert/strict';
import {generateText,Output} from 'ai';
import {z} from 'zod';
import {createOpenAIModel} from '../lib/openai-provider.js';
import {aiPolicy} from '../lib/ai-policy.js';

test('AI Picks sends one authenticated OpenAI Responses request with storage disabled',async()=>{
 const calls=[];
 const model=createOpenAIModel(aiPolicy.model,{apiKey:'fixture-key',fetchImpl:async(url,options)=>{
  calls.push({url:String(url),headers:new Headers(options.headers),body:JSON.parse(options.body)});
  return Response.json({error:{message:'Test provider rejection',code:'invalid_api_key'}},{status:401});
 }});
 await assert.rejects(generateText({
  model,prompt:'Sample candidates',output:Output.object({schema:z.object({picks:z.array(z.string())})}),
  providerOptions:{openai:{store:false,reasoningEffort:'none'}},maxOutputTokens:1400,maxRetries:0
 }),{statusCode:401});
 assert.equal(calls.length,1);
 const [{url,headers,body}]=calls;
 assert.equal(url,'https://api.openai.com/v1/responses');
 assert.equal(headers.get('authorization'),'Bearer fixture-key');
 assert.equal(body.model,'gpt-6-luna');
 assert.equal(body.store,false);
 assert.equal(body.reasoning.effort,'none');
 assert.equal(body.max_output_tokens,1400);
 assert.equal(body.text.format.type,'json_schema');
});
