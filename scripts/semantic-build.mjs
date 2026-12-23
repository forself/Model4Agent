// The two MiniLM packs ship Unigram tokenizers. Do not distribute unrelated
// BPE model code, its priority queue or LRU cache in the semantic worker.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const sourceHash = '3fafb6daf1bea216ee5a271b5a40bef3695ceea05402b392fb732d10024f2209';
const notice = '/*! Hugging Face @huggingface/tokenizers 0.3.0, Apache-2.0. Modified by Model4Agent to omit the BPE model, priority queue and LRU cache. See model-notices/tokenizers.txt. */';

export function semanticTokenizer() {
  return {
    name: 'semantic-tokenizer',
    setup(build) {
      build.onLoad({ filter: /[\\/]@huggingface[\\/]tokenizers[\\/]dist[\\/]tokenizers\.mjs$/ }, async ({ path }) => {
        const source = await readFile(path, 'utf8');
        assert.equal(createHash('sha256').update(source).digest('hex'), sourceHash,
          'Unexpected tokenizer source. Review dependencies and notices before upgrading.');
        const begin = source.indexOf('// src/utils/data-structures/PriorityQueue.ts');
        const end = source.indexOf('// src/core/tokenizerModelImplementations/Legacy.ts');
        assert.ok(begin > 0 && end > begin);
        const contents = notice + '\n' + (source.slice(0, begin) + source.slice(end))
          .replace('return new BPE_default(model);', 'throw new Error("Unsupported tokenizer model");')
          .replace('  BPE_default as BPE,', '');
        assert.doesNotMatch(contents, /PriorityQueue|_heap|BPE_default\b|LRUCache/);
        return { contents, loader: 'js' };
      });
      build.onEnd(result => {
        if (result.errors.length) return;
        const worker = result.outputFiles[0].text;
        assert.ok(worker.includes(notice) && worker.includes('Copyright (c) Microsoft Corporation.'));
        assert.doesNotMatch(worker, /_heap|PriorityQueue|Invalid BPE merge/);
      });
    },
  };
}
