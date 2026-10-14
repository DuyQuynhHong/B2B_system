import { Injectable } from '@nestjs/common';
import { mapRole } from '../common/identity.mapper.js';
import type { RoleResponse } from '../common/identity.types.js';
import { RolesRepository } from './roles.repository.js';

@Injectable()
export class RolesService {
  constructor(private readonly roles: RolesRepository) {}

  async findAll(): Promise<RoleResponse[]> {
    return (await this.roles.findAll()).map(mapRole);
  }
}
