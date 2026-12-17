import fs from 'fs';
import { buildSchema, printSchema } from 'graphql';
import { typeDefs } from '../src/graphql/typeDefs.js';

// The schema is a TypeScript string; codegen reads SDL, so print it first.
fs.writeFileSync('schema.graphql', printSchema(buildSchema(typeDefs)));
console.log('schema.graphql written');
