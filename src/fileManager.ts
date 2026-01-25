import * as fs from "node:fs";
import path from "node:path";
import { bundle } from "@readme/openapi-parser";
import { Validator } from "@seriousme/openapi-schema-validator";
import consola from "consola";
import type { OpenAPIObject } from "openapi3-ts/oas31";

export class FileManager {
  constructor(
    private readonly inputPath: string,
    private readonly outputPath: string,
  ) {}

  public async load() {
    const bundled = await bundle(this.inputPath);

    const validator = new Validator();
    const res = await validator.validate(bundled);
    if (!res.valid) {
      throw res.errors;
    }

    const spec = validator.specification as OpenAPIObject;

    if (!spec.openapi.startsWith("3.1")) {
      throw new Error(
        `Only OpenAPI 3.1.x is supported. Found version: ${spec.openapi}`,
      );
    }

    return spec;
  }

  public write(output: string) {
    try {
      const dir = path.dirname(this.outputPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        consola.info(`Created output directory: ${dir}`);
      }
      fs.writeFileSync(this.outputPath, output, "utf-8");
      consola.success(`File successfully written to: ${this.outputPath}`);
    } catch (e) {
      consola.error(`Failed to write output file at ${this.outputPath}:`, e);
    }
  }
}
