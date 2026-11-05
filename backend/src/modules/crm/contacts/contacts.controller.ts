import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { CreateContactDto, UpdateContactDto } from '../shared/crm-base.dto.js';
import { ContactsService } from './contacts.service.js';

@ApiTags('Customer contacts')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('customers/:customerId/contacts')
export class ContactsController {
  constructor(private readonly service: ContactsService) {}

  @Get()
  @ApiOperation({ summary: 'List customer contacts' })
  list(@Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string) {
    return this.service.list(customerId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a customer contact' })
  create(
    @Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string,
    @Body() dto: CreateContactDto,
  ) {
    return this.service.create(customerId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a customer contact' })
  update(
    @Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateContactDto,
  ) {
    return this.service.update(customerId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a customer contact' })
  remove(
    @Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.service.remove(customerId, id);
  }
}
