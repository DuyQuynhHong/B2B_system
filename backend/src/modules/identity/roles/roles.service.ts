import { Injectable } from '@nestjs/common';
import type { user_role } from '../../../../generated/prisma/enums.js';
import { RolesRepository } from './roles.repository.js';

@Injectable()
export class RolesService {
  constructor(private readonly roles: RolesRepository) {}

  findAll(): user_role[] {
    return this.roles.findAll();
  }
}
