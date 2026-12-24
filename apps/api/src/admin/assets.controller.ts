import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiConsumes, ApiQuery, ApiTags } from '@nestjs/swagger';
import { assetNameSchema, sceneFileSchema, type AssetRef } from '@su-viet/shared';
import type { Request, Response } from 'express';
import { API_PREFIX } from '../app.setup.js';
import { Public, Roles } from '../auth/session.js';
import { AppError } from '../common/app-error.js';
import { ApiZodBody, ZodBody, ZodPipe } from '../common/zod.js';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';
import { ContentService } from './content.service.js';

const UPLOAD_PATH = `/${API_PREFIX}/uploads/`;

/** Looks at the content, not the file name: anybody can rename a file. */
export function detectAsset(data: Buffer): AssetRef['type'] {
  // glTF binary header: "glTF", version 2, total length
  if (data.length >= 12 && data.toString('latin1', 0, 4) === 'glTF') {
    if (data.readUInt32LE(4) === 2 && data.readUInt32LE(8) === data.length) return 'glb';
  } else {
    try {
      if (sceneFileSchema.safeParse(JSON.parse(data.toString('utf8'))).success) return 'scene-json';
    } catch {
      // not JSON
    }
  }
  throw new AppError(400, 'FILE_TYPE');
}

@ApiTags('admin: assets')
@Roles('editor', 'admin')
@Controller('admin/assets')
export class AssetsController {
  constructor(
    private readonly content: ContentService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get()
  list() {
    return this.content.listAssets();
  }

  /** The file itself is the request body; ?name= is what editors see in lists. */
  @Post()
  @ApiConsumes('application/octet-stream')
  @ApiQuery({ name: 'name' })
  async upload(
    @Query(new ZodPipe(assetNameSchema)) query: { name: string },
    @Req() request: Request,
  ) {
    const data: unknown = request.body;
    if (!Buffer.isBuffer(data)) throw new AppError(400, 'FILE_TYPE');
    const type = detectAsset(data);
    const file = `${randomUUID()}.${type === 'glb' ? 'glb' : 'json'}`;
    await mkdir(this.env.UPLOAD_DIR, { recursive: true });
    await writeFile(join(this.env.UPLOAD_DIR, file), data);
    return this.content.registerAsset({
      name: query.name,
      type,
      sizeBytes: data.length,
      path: UPLOAD_PATH + file,
    });
  }

  @Patch(':id')
  @HttpCode(204)
  @ApiZodBody(assetNameSchema)
  rename(@Param('id', ParseIntPipe) id: number, @ZodBody(assetNameSchema) body: { name: string }) {
    return this.content.renameAsset(id, body.name);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    const path = await this.content.deleteAsset(id);
    // Files shipped with the web app stay; only uploads belong to this folder.
    if (path.startsWith(UPLOAD_PATH)) {
      await rm(join(this.env.UPLOAD_DIR, basename(path)), { force: true });
    }
  }
}

/** Public like the files under /assets: the guest trial needs them too. */
@ApiTags('play')
@Controller('uploads')
export class UploadsController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Public()
  @Get(':file')
  send(@Param('file') file: string, @Res() response: Response): void {
    if (!/^[0-9a-f-]{36}\.(glb|json)$/.test(file)) throw new AppError(404, 'NOT_FOUND');
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (file.endsWith('.glb')) response.type('model/gltf-binary');
    response.sendFile(
      file,
      { root: resolve(this.env.UPLOAD_DIR), cacheControl: false },
      (error) => {
        if (!error || response.headersSent) return;
        response.setHeader('Cache-Control', 'no-store');
        response.status(404).json({ code: 'NOT_FOUND', message: 'Không tìm thấy tệp này.' });
      },
    );
  }
}
