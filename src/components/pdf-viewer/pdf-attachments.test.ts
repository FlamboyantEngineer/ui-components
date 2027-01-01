import { describe, expect, it } from 'vitest';
import {
  classifyAttachment,
  fileAttachmentAnnotationType,
  isPinnedFile,
  listAttachments,
} from './pdf-attachments.js';

const pin = (fileId: string, pageIndex: number, filename = `${fileId}.stl`) => ({
  annotationType: fileAttachmentAnnotationType,
  fileId,
  file: { filename, description: 'Pinned' },
  pageIndex,
  rect: [10, 20, 30, 40],
});

const model = (mediaType: string) => ({ kind: 'model', mediaType });

describe('PDF attachments', () => {
  it('UIC-PDF-VIEWER-12.1 gives each file a kind and media type from its extension', () => {
    expect(classifyAttachment('Bracket.STEP')).toEqual({ kind: 'model', mediaType: 'model/step' });
    expect(classifyAttachment('part.stp').kind).toBe('model');
    const other = { kind: 'file', mediaType: 'application/octet-stream' };
    for (const [name, expected] of [
      ['part.p21', model('model/step')],
      ['part.StPZ', model('model/step+zip')],
      ['part.StepZ', model('model/step+zip')],
      ['part.stpa', model('model/step+zip')],
      ['part.stp.GZ', model('application/gzip')],
      ['part.v1.Step.gz', model('application/gzip')],
      ['part.P21.gz', model('application/gzip')],
      ['photo.jpg.gz', other],
      ['mesh.stl.gz', other],
      ['archive.gz', other],
    ] as const) {
      expect(classifyAttachment(name), name).toEqual(expected);
    }
    expect(classifyAttachment('part.igs')).toEqual({ kind: 'model', mediaType: 'model/iges' });
    expect(classifyAttachment('part.stl').kind).toBe('model');
    expect(classifyAttachment('scene.glb').mediaType).toBe('model/gltf-binary');
    expect(classifyAttachment('scene.gltf').mediaType).toBe('model/gltf+json');
    expect(classifyAttachment('sheet.pdf')).toEqual({ kind: 'pdf', mediaType: 'application/pdf' });
    expect(classifyAttachment('photo.jpg')).toEqual({ kind: 'image', mediaType: 'image/jpeg' });
    expect(classifyAttachment('notes.txt')).toEqual({
      kind: 'file',
      mediaType: 'application/octet-stream',
    });
    expect(classifyAttachment('README')).toEqual({
      kind: 'file',
      mediaType: 'application/octet-stream',
    });
    // An inherited property is no extension.
    expect(classifyAttachment('object.constructor').kind).toBe('file');
  });

  it('UIC-PDF-VIEWER-12.1 lists the catalog files in order, then pinned files by page, once each', () => {
    const catalog = new Map([
      ['b.step', { filename: 'b.step', description: 'Model' }],
      ['a.pdf', { filename: 'a.pdf' }],
    ]);
    const files = listAttachments(catalog, [
      pin('late', 3),
      pin('early', 0),
      pin('early', 2),
      { annotationType: 1, fileId: 'link' },
    ]);
    expect(files.map((file) => [file.id, file.pageIndex])).toEqual([
      ['b.step', null],
      ['a.pdf', null],
      ['early', 0],
      ['late', 3],
    ]);
    expect(files[0]).toMatchObject({
      name: 'b.step',
      description: 'Model',
      kind: 'model',
      rect: null,
    });
    expect(files[1]).toMatchObject({ description: '', kind: 'pdf' });
    expect(files[2]).toMatchObject({ name: 'early.stl', rect: [10, 20, 30, 40] });
  });

  it('UIC-PDF-VIEWER-12.1 names a file without a name by its id and reads no list as empty', () => {
    expect(listAttachments(new Map([['id-1', { filename: '' }]]), [])[0]?.name).toBe('id-1');
    expect(listAttachments(null, [])).toEqual([]);
  });

  it('UIC-PDF-VIEWER-12.3 reads only well-formed file attachment annotations as pins', () => {
    expect(isPinnedFile(pin('a', 0))).toBe(true);
    expect(isPinnedFile({ ...pin('a', 0), annotationType: 2 })).toBe(false);
    expect(isPinnedFile({ ...pin('a', 0), fileId: undefined })).toBe(false);
    expect(isPinnedFile({ ...pin('a', 0), rect: ['1'] })).toBe(false);
    expect(isPinnedFile({ ...pin('a', 0), file: null })).toBe(false);
    expect(isPinnedFile({ ...pin('a', 0), pageIndex: '0' })).toBe(false);
    expect(isPinnedFile({})).toBe(false);
  });
});
