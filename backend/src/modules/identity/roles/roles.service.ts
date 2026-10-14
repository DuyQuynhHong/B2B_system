import { Injectable } from '@nestjs/common';
import { user_role } from '../../../../generated/prisma/enums.js';

@Injectable()
export class RolesService {
  findAll(): user_role[] {
    return Object.values(user_role);
  }
}
