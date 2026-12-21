import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ChangePasswordDto,
  CreateUserDto,
  LoginDto,
  UpdateUserDto,
} from './auth.dto.js';
import {
  type AuthedRequest,
  clearSessionCookie,
  clientIp,
  CurrentUser,
  Public,
  readCookie,
  Roles,
  SESSION_COOKIE,
  setSessionCookie,
} from './auth.guard.js';
import { AuthService, type User } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, token, expiresAt } = await this.auth.login(
      dto.username,
      dto.password,
      clientIp(req),
    );
    setSessionCookie(req, res, token, expiresAt);
    return user;
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) this.auth.logout(token);
    clearSessionCookie(req, res);
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return user;
  }

  /** Changes your own password; other sessions are signed out, this one continues. */
  @Post('password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: User,
    @Body() dto: ChangePasswordDto,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.changeOwnPassword(user.id, dto.currentPassword, dto.newPassword);
    const { token, expiresAt } = this.auth.startSession(user.id);
    setSessionCookie(req, res, token, expiresAt);
  }
}

/** Onboarding and managing accounts: admins only. */
@Controller('users')
@Roles('admin')
export class UsersController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  list() {
    return this.auth.listUsers();
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.auth.createUser(dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.auth.updateUser(actor.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() actor: User, @Param('id', ParseUUIDPipe) id: string) {
    this.auth.deleteUser(actor.id, id);
  }
}
